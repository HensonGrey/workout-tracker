import { type Ref, useContext } from 'react';
import { Text, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';

import { ThemePalette } from '@/themes';

type TextFieldProps = Omit<TextInputProps, 'className'> & {
  label: string;
  error?: string | null;
  /** Outlines the field as invalid when its error message is shown elsewhere. */
  invalid?: boolean;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, error, invalid = !!error, ...inputProps }: TextFieldProps) {
  const theme = useContext(ThemePalette);
  return (
    <View className="gap-2">
      <Text className="text-meta font-semibold text-text">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        selectionColor={theme.accent}
        className={`min-h-14 rounded-control border-2 bg-surface px-4 py-3 text-body text-text ${
          invalid ? 'border-danger' : 'border-outline focus:border-accent'
        }`}
        {...inputProps}
      />
      {error ? <Text accessibilityRole="alert" className="text-meta text-danger">{error}</Text> : null}
    </View>
  );
}
