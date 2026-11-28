import { Text, View } from 'react-native';

import { Icon, IconButton } from '@/components/icon';

export function ActiveLabel() {
  return (
    <View className="max-w-full flex-row items-center gap-1 self-start rounded-full bg-tint px-3 py-1">
      <Icon name="check" size={16} color="accent" />
      <Text className="shrink text-meta font-semibold text-accent">Active</Text>
    </View>
  );
}

type RowTextProps = { index: number; name: string; detail?: string };

/** A ruled row's ordinal, wrapping name and muted detail, without the rule. */
export function RowText({ index, name, detail }: RowTextProps) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 py-3">
      <Text className="min-w-[32px] text-meta font-semibold tabular-nums text-muted">
        {String(index + 1).padStart(2, '0')}
      </Text>
      <View className="flex-1 gap-1">
        <Text className="text-row font-semibold text-text">{name}</Text>
        {detail ? <Text className="text-meta text-muted">{detail}</Text> : null}
      </View>
    </View>
  );
}

type AddButtonProps = {
  /** What a screen reader calls the plus, such as "Add day". */
  label: string;
  /** The short line above the plus when the list has no rows. */
  emptyText?: string;
  disabled?: boolean;
  onPress: () => void;
};

/** The end of a list: a plus directly below the last row, which scrolls with it. */
export function AddButton({ label, emptyText, disabled, onPress }: AddButtonProps) {
  return (
    <View className="items-start gap-3 pt-3">
      {emptyText ? <Text className="text-body text-muted">{emptyText}</Text> : null}
      <IconButton name="add" label={label} variant="filled" disabled={disabled} onPress={onPress} />
    </View>
  );
}
