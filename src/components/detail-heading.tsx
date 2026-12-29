import { Pressable, Text, View } from 'react-native';

import { NameFields } from '@/components/name-fields';

type DetailHeadingProps = {
  kind: 'program' | 'day';
  name: string;
  /** A muted line below the name, such as "3 days". */
  detail: string;
  editing: boolean;
  disabled: boolean;
  onEdit: (editing: boolean) => void;
  onSave: (name: string) => Promise<void>;
};

export function DetailHeading({ kind, name, detail, editing, disabled, onEdit, onSave }: DetailHeadingProps) {
  return (
    <View className="mb-4 mt-2 w-full">
      {editing ? (
        <NameFields
          kind={kind}
          initialName={name}
          onCancel={() => onEdit(false)}
          onSave={async (value) => {
            await onSave(value);
            onEdit(false);
          }}
        />
      ) : (
        <View className="items-start">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rename ${name}`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onEdit(true)}
            className="min-h-12 shrink justify-center rounded-control active:bg-tint">
            <Text className="text-display font-semibold text-text">{name}</Text>
          </Pressable>
          <Text className="text-body tabular-nums text-muted">{detail}</Text>
        </View>
      )}
    </View>
  );
}
