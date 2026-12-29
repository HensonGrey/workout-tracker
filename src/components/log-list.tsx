import { Text, View } from 'react-native';

import { IconButton } from '@/components/icon';

export function ActiveLabel() {
  return <Text className="text-meta text-muted">Active</Text>;
}

/** A row's wrapping name with its muted detail on the right, or below when both don't fit. */
export function RowText({ name, detail }: { name: string; detail?: string }) {
  return (
    <View className="min-h-12 flex-row flex-wrap content-center items-center justify-between gap-x-4 py-3">
      <Text className="shrink text-body text-text">{name}</Text>
      {detail ? <Text className="shrink text-body tabular-nums text-muted">{detail}</Text> : null}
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
    <View className="items-start gap-3 pt-2">
      {emptyText ? <Text className="text-body text-muted">{emptyText}</Text> : null}
      <IconButton name="add" label={label} variant="filled" disabled={disabled} onPress={onPress} />
    </View>
  );
}
