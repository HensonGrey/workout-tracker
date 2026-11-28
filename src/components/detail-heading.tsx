import { Pressable, Text, View } from 'react-native';

import { NameFields } from '@/components/name-fields';

type DetailHeadingProps = {
  kind: 'program' | 'day';
  name: string;
  editing: boolean;
  disabled: boolean;
  onEdit: (editing: boolean) => void;
  onSave: (name: string) => Promise<void>;
};

export function DetailHeading({ kind, name, editing, disabled, onEdit, onSave }: DetailHeadingProps) {
  return (
    <View className="mb-6 mt-2 w-full">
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Rename ${name}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onEdit(true)}
          className="min-h-12 justify-center rounded-control active:bg-tint">
          <Text className="text-display font-bold tracking-tight text-text">{name}</Text>
        </Pressable>
      )}
    </View>
  );
}
