import { type ReactNode, useContext, useState } from 'react';
import { type AccessibilityActionEvent, type AccessibilityActionInfo, AccessibilityInfo, View } from 'react-native';
import Animated, { type AnimatedRef, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Sortable, { useItemContext } from 'react-native-sortables';
import { scheduleOnRN } from 'react-native-worklets';

import { DangerIcon } from '@/components/icon';
import { RowText } from '@/components/log-list';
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
  /** Adds a red trash icon on the right of each row, which never opens or lifts the row. */
  onRemove?: (item: T) => void;
  getRemoveLabel?: (item: T) => string;
};

export function ReorderList<T extends NamedItem>({
  items, scrollRef, disabled = false, onReorder, onOpen, openHint, getDetail, getLabel, onRemove, getRemoveLabel,
}: ReorderListProps<T>) {
  // Sortable.Grid only re-syncs its order when the keys in `data` change, so the dropped order shows until new items arrive.
  const [dropped, setDropped] = useState<{ base: T[]; order: T[] } | null>(null);
  const order = dropped?.base === items ? dropped.order : items;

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
            }}
            remove={onRemove ? {
              label: getRemoveLabel?.(item) ?? `Remove ${item.name}`,
              onPress: () => {
                if (!disabled) onRemove(item);
              },
            } : undefined}>
            <RowText index={index} name={item.name} detail={getDetail?.(item)} />
          </SortableRow>
        );
      }}
    />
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
  remove?: { label: string; onPress: () => void };
};

function SortableRow({ children, label, hint, actions, disabled, draggable, onOpen, onAction, remove }: SortableRowProps) {
  const theme = useContext(ThemePalette);
  const { isActive } = useItemContext();
  const touchStart = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    backgroundColor: withTiming(isActive.get() ? theme.tint : theme.background, { duration: 100 }),
  }));
  return (
    <Animated.View style={style}>
      <View className="flex-row items-center border-b border-rule">
        {/* The grid's custom handle covers only the row body, so a press on the trash can't lift the row. */}
        <View className="flex-1">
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
                if (!disabled && (!draggable || Date.now() - touchStart.get() < holdDelay)) scheduleOnRN(onOpen);
              }}>
              {children}
            </Sortable.Touchable>
          </Sortable.Handle>
        </View>
        {remove ? (
          <Sortable.Touchable
            accessible
            accessibilityRole="button"
            accessibilityLabel={remove.label}
            accessibilityState={{ disabled }}
            accessibilityActions={disabled ? [] : [{ name: 'activate', label: 'Remove' }]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === 'activate') remove.onPress();
            }}
            onAccessibilityTap={remove.onPress}
            onTap={remove.onPress}>
            <View className="min-h-12 min-w-12 items-center justify-center">
              <DangerIcon name="trash" disabled={disabled} />
            </View>
          </Sortable.Touchable>
        ) : null}
      </View>
    </Animated.View>
  );
}
