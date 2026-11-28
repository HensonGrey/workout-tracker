import { type ReactNode, useContext, useState } from 'react';
import { type AccessibilityActionEvent, type AccessibilityActionInfo, AccessibilityInfo, View } from 'react-native';
import Animated, { type AnimatedRef, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import Sortable, { useItemContext } from 'react-native-sortables';

import { Icon } from '@/components/icon';
import { ThemePalette } from '@/themes';

/** Move up / Move down for screen readers, which cannot drag; spread onto the row's main control. */
export type ReorderActions = {
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
};

type ReorderRow = { index: number; handle: ReactNode; reorderActions: ReorderActions };

type ReorderListProps<T> = {
  items: T[];
  getId: (item: T) => number;
  getName: (item: T) => string;
  scrollRef: AnimatedRef<Animated.ScrollView>;
  disabled?: boolean;
  /** Called once per drop or screen-reader move, with every id in the new order. */
  onReorder: (ids: number[]) => void;
  renderRow: (item: T, row: ReorderRow) => ReactNode;
};

export function ReorderList<T>({ items, getId, getName, scrollRef, disabled = false, onReorder, renderRow }: ReorderListProps<T>) {
  // Sortable.Grid only re-syncs its order when the keys in `data` change, so the dropped order shows until new items arrive.
  const [dropped, setDropped] = useState<{ base: T[]; order: T[] } | null>(null);
  const order = dropped?.base === items ? dropped.order : items;

  function saveOrder(next: T[]) {
    setDropped({ base: items, order: next });
    onReorder(next.map(getId));
  }

  function move(index: number, offset: number) {
    const target = index + offset;
    if (disabled || target < 0 || target >= order.length) return;
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    saveOrder(next);
    AccessibilityInfo.announceForAccessibility(`${getName(item)} moved to position ${target + 1} of ${next.length}.`);
  }

  function reorderActions(index: number): ReorderActions {
    const actions: AccessibilityActionInfo[] = [];
    if (index > 0) actions.push({ name: 'moveUp', label: 'Move up' });
    if (index < order.length - 1) actions.push({ name: 'moveDown', label: 'Move down' });
    return {
      accessibilityActions: actions,
      onAccessibilityAction: ({ nativeEvent }) => {
        if (nativeEvent.actionName === 'moveUp') move(index, -1);
        else if (nativeEvent.actionName === 'moveDown') move(index, 1);
      },
    };
  }

  return (
    <Sortable.Grid
      data={order}
      keyExtractor={(item) => String(getId(item))}
      customHandle
      sortEnabled={!disabled}
      scrollableRef={scrollRef}
      overDrag="vertical"
      activeItemScale={1.02}
      inactiveItemOpacity={1}
      onDragEnd={({ fromIndex, toIndex, data }) => {
        if (fromIndex !== toIndex) saveOrder(data);
      }}
      renderItem={({ item, index }) => (
        <LiftedRow>
          {renderRow(item, {
            index,
            handle: order.length > 1 ? <DragHandle /> : null,
            reorderActions: reorderActions(index),
          })}
        </LiftedRow>
      )}
    />
  );
}

/** Rows have no fill of their own, so this paints paper at rest and tint while lifted, covering the rows it passes. */
function LiftedRow({ children }: { children: ReactNode }) {
  const theme = useContext(ThemePalette);
  const { isActive } = useItemContext();
  const style = useAnimatedStyle(() => ({
    backgroundColor: withTiming(isActive.get() ? theme.tint : theme.background, { duration: 150 }),
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function DragHandle() {
  return (
    <Sortable.Handle>
      <View aria-hidden pointerEvents="none" className="min-h-12 min-w-12 items-center justify-center">
        <Icon name="grip" color="muted" />
      </View>
    </Sortable.Handle>
  );
}
