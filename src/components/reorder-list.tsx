import { type ReactNode, type RefObject, useContext, useEffect, useRef, useState } from 'react';
import { type AccessibilityActionEvent, type AccessibilityActionInfo, AccessibilityInfo, Pressable, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { type AnimatedRef, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Sortable, { useItemContext } from 'react-native-sortables';
import { scheduleOnRN } from 'react-native-worklets';

import { NumberedRow } from '@/components/log-list';
import { ThemePalette } from '@/themes';

const holdDelay = 160;

type NamedItem = { id: number; name: string };

type ReorderListProps<T extends NamedItem> = {
  items: T[];
  scrollRef: AnimatedRef<Animated.ScrollView>;
  disabled?: boolean;
  /** Called once per drop or screen-reader move, with every id in the new order. */
  onReorder: (ids: number[]) => void;
  onOpen: (item: T) => void;
  openHint: string;
  getDetail?: (item: T) => string;
  getLabel?: (item: T) => string;
  getMark?: (item: T) => string | undefined;
  /** Called by the red minus that a swipe to the left uncovers. */
  onRemove: (item: T) => void;
  getRemoveLabel: (item: T) => string;
};

export function ReorderList<T extends NamedItem>({
  items, scrollRef, disabled = false, onReorder, onOpen, openHint, getDetail, getLabel, getMark, onRemove, getRemoveLabel,
}: ReorderListProps<T>) {
  // Sortable.Grid only re-syncs its order when the keys in `data` change, so the dropped order shows until new items arrive.
  const [dropped, setDropped] = useState<{ base: T[]; order: T[] } | null>(null);
  const order = dropped?.base === items ? dropped.order : items;
  const swipedRef = useRef<SwipeableMethods>(null);

  function saveOrder(next: T[]) {
    setDropped({ base: items, order: next });
    onReorder(next.map((item) => item.id));
  }

  function move(index: number, offset: number) {
    const target = index + offset;
    if (disabled || target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    saveOrder(next);
    AccessibilityInfo.announceForAccessibility(`${item.name} moved to position ${target + 1} of ${next.length}.`);
  }

  return (
    <Sortable.Grid
      data={order}
      keyExtractor={(item) => String(item.id)}
      customHandle
      rowGap={8}
      dragActivationDelay={holdDelay}
      dragActivationFailOffset={8}
      sortEnabled={!disabled && order.length > 1}
      itemEntering={null}
      itemExiting={null}
      scrollableRef={scrollRef}
      overDrag="vertical"
      activeItemScale={1.02}
      inactiveItemOpacity={1}
      onDragEnd={({ fromIndex, toIndex, data }) => {
        if (fromIndex !== toIndex) saveOrder(data);
      }}
      renderItem={({ item, index }) => {
        const actions: AccessibilityActionInfo[] = [{ name: 'activate', label: 'Open' }];
        if (index > 0) actions.push({ name: 'moveUp', label: 'Move up' });
        if (index < order.length - 1) actions.push({ name: 'moveDown', label: 'Move down' });
        actions.push({ name: 'remove', label: getRemoveLabel(item) });
        const remove = () => {
          if (!disabled) onRemove(item);
        };
        const open = () => {
          if (!disabled) onOpen(item);
        };
        return (
          <SortableRow
            label={getLabel?.(item) ?? item.name}
            hint={openHint}
            actions={actions}
            disabled={disabled}
            draggable={order.length > 1}
            onOpen={open}
            onAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'activate') open();
              if (nativeEvent.actionName === 'moveUp') move(index, -1);
              if (nativeEvent.actionName === 'moveDown') move(index, 1);
              if (nativeEvent.actionName === 'remove') remove();
            }}
            removeLabel={getRemoveLabel(item)}
            onRemove={remove}
            swipedRef={swipedRef}>
            <NumberedRow number={index + 1} name={item.name} detail={getDetail?.(item)} mark={getMark?.(item)} />
          </SortableRow>
        );
      }}
    />
  );
}

/** Plain red in both themes, as dark's danger is a pale pink. Grows as the row is swiped, so it never shows behind a closed row. */
function MinusCircle({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const shown = Math.min(progress.get(), 1);
    return { opacity: shown, transform: [{ scale: 0.5 + shown / 2 }] };
  });
  return (
    <Animated.View style={style}>
      <View className="h-12 w-12 items-center justify-center rounded-full bg-[#CF3A3A]">
        <View className="h-[3px] w-5 rounded-full bg-white" />
      </View>
    </Animated.View>
  );
}

type SortableRowProps = {
  children: ReactNode;
  label: string;
  hint: string;
  actions: AccessibilityActionInfo[];
  disabled: boolean;
  draggable: boolean;
  onOpen: () => void;
  onAction: (event: AccessibilityActionEvent) => void;
  removeLabel: string;
  onRemove: () => void;
  /** The one row of the list that is swiped open. */
  swipedRef: RefObject<SwipeableMethods | null>;
};

function SortableRow({
  children, label, hint, actions, disabled, draggable, onOpen, onAction, removeLabel, onRemove, swipedRef,
}: SortableRowProps) {
  const theme = useContext(ThemePalette);
  const { isActive } = useItemContext();
  const swipe = useRef<SwipeableMethods>(null);
  const touchStart = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    backgroundColor: withTiming(isActive.get() ? theme.tint : theme.surface, { duration: 100 }),
  }));

  // A removed row must not be asked to close when another one opens.
  useEffect(() => {
    const row = swipe.current;
    return () => {
      if (swipedRef.current === row) swipedRef.current = null;
    };
  }, [swipedRef]);

  function tap() {
    if (swipedRef.current && swipedRef.current === swipe.current) swipe.current.close();
    else onOpen();
  }

  return (
    <ReanimatedSwipeable
      ref={swipe}
      enabled={!disabled}
      friction={1}
      rightThreshold={24}
      overshootRight={false}
      onSwipeableWillOpen={() => {
        if (swipedRef.current !== swipe.current) swipedRef.current?.close();
        swipedRef.current = swipe.current;
      }}
      // Cleared only once closed, so the tap that closes a row doesn't also open its screen.
      onSwipeableClose={() => {
        if (swipedRef.current === swipe.current) swipedRef.current = null;
      }}
      renderRightActions={(progress) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
          onPress={onRemove}
          className="w-16 items-end justify-center active:opacity-60">
          <MinusCircle progress={progress} />
        </Pressable>
      )}>
      <Sortable.Handle>
        <Sortable.Touchable
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={hint}
          accessibilityState={{ disabled }}
          accessibilityActions={disabled ? [] : actions}
          onAccessibilityAction={onAction}
          onAccessibilityTap={onOpen}
          failDistance={8}
          onTouchesDown={() => {
            'worklet';
            touchStart.set(Date.now());
          }}
          onTap={() => {
            'worklet';
            // The library's simultaneous tap can also recognize a stationary hold on release.
            if (!disabled && (!draggable || Date.now() - touchStart.get() < holdDelay)) scheduleOnRN(tap);
          }}>
          <Animated.View style={[{ borderRadius: 14, paddingHorizontal: 16 }, style]}>{children}</Animated.View>
        </Sortable.Touchable>
      </Sortable.Handle>
    </ReanimatedSwipeable>
  );
}
