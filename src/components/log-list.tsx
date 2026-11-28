import { type ReactNode } from 'react';
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';

export function ActiveLabel() {
  return (
    <View className="max-w-full flex-row items-center gap-1 self-start rounded-full bg-tint px-3 py-1">
      <Icon name="check" size={16} color="accent" />
      <Text className="shrink text-meta font-semibold text-accent">Active</Text>
    </View>
  );
}

function Ordinal({ index }: { index: number }) {
  return (
    <Text className="min-w-[32px] text-meta font-semibold tabular-nums text-muted">
      {String(index + 1).padStart(2, '0')}
    </Text>
  );
}

export function DayRow({ index, name, children }: { index: number; name: string; children?: ReactNode }) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 border-b border-rule py-3">
      <Ordinal index={index} />
      <Text className="flex-1 text-row font-semibold text-text">{name}</Text>
      {children}
    </View>
  );
}

type RuledRowProps = {
  index: number;
  name: string;
  detail?: string;
  chevron?: boolean;
  accessibilityLabel?: string;
  accessibilityHint: string;
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  disabled?: boolean;
  onPress: () => void;
  /** Trailing controls, such as More and the drag handle. */
  children?: ReactNode;
};

export function RuledRow({
  index,
  name,
  detail,
  chevron = false,
  accessibilityLabel,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  disabled = false,
  onPress,
  children,
}: RuledRowProps) {
  const { fontScale } = useWindowDimensions();
  // Room for a short name at the current text size; with less, the trailing controls wrap onto their own line.
  const minNameWidth = 200 * fontScale;
  return (
    <View className="min-h-16 flex-row flex-wrap items-center gap-x-3 gap-y-1 border-b border-rule py-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? name}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        disabled={disabled}
        onPress={onPress}
        style={{ minWidth: minNameWidth }}
        className="min-h-12 flex-1 flex-row items-center gap-3 rounded-control active:bg-tint">
        <Ordinal index={index} />
        <View className="flex-1 gap-1">
          <Text className="text-row font-semibold text-text">{name}</Text>
          {detail ? <Text className="text-meta text-muted">{detail}</Text> : null}
        </View>
        {chevron ? <Icon name="chevron" color="muted" size={18} /> : null}
      </Pressable>
      {children ? <View className="ml-auto flex-row items-center">{children}</View> : null}
    </View>
  );
}

export function AddFooter({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View className="w-full max-w-[640px] self-center bg-background px-5 py-3">
      <Button label={label} icon="add" disabled={disabled} onPress={onPress} />
    </View>
  );
}
