import { Text, View } from 'react-native';

import { IconButton } from '@/components/icon';

export function ActiveLabel() {
  return <Text className="text-meta text-muted">Active</Text>;
}

type NumberedRowProps = {
  /** The row's place in the list, from 1. */
  number: number;
  name: string;
  detail?: string;
  /** A short mark at the right, such as "Up next". */
  mark?: string;
};

/** A numbered name with its muted detail below. */
export function NumberedRow({ number, name, detail, mark }: NumberedRowProps) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 py-3">
      <Text className="min-w-6 text-row font-semibold tabular-nums text-muted">{number}</Text>
      <View className="flex-1">
        <Text className="text-body font-semibold text-text">{name}</Text>
        {detail ? <Text className="text-meta tabular-nums text-muted">{detail}</Text> : null}
      </View>
      {mark ? <Text className="text-meta font-semibold text-accent">{mark}</Text> : null}
    </View>
  );
}

/** Says what the rows can do, as neither gesture shows. */
export function ListHint({ count }: { count: number }) {
  if (!count) return null;
  return <Text className="pb-3 text-meta text-muted">{count > 1 ? 'Hold to reorder, swipe left to delete.' : 'Swipe left to delete.'}</Text>;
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
