import { type Ref, useContext } from 'react';
import { Text, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';

import { ThemePalette } from '@/themes';

type TextFieldProps = Omit<TextInputProps, 'className'> & {
  label: string;
  error?: string | null;
  /** Outlines the field as invalid when its error message is shown elsewhere. */
  invalid?: boolean;
  /** A unit such as "kg", which puts the label, the input and the unit on one line; `style` sets the input's width. */
  unit?: string;
  ref?: Ref<TextInputInstance>;
};

export function TextField({ label, error, invalid = !!error, unit, ...inputProps }: TextFieldProps) {
  const theme = useContext(ThemePalette);
  const input = (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={theme.outline}
      selectionColor={theme.accent}
      className={`min-h-14 rounded-control border-2 bg-surface px-4 py-3 text-body text-text ${unit ? 'shrink' : ''} ${
        invalid ? 'border-danger' : 'border-surface focus:border-accent'
      }`}
      {...inputProps}
    />
  );
  return (
    <View className="gap-2">
      {unit ? (
        <View className="flex-row items-center gap-3">
          <Text className="flex-1 text-body text-text">{label}</Text>
          {input}
          <Text aria-hidden className="text-body text-muted">{unit}</Text>
        </View>
      ) : (
        <>
          <Text className="text-meta text-muted">{label}</Text>
          {input}
        </>
      )}
      {error ? <Text accessibilityRole="alert" className="text-meta text-danger">{error}</Text> : null}
    </View>
  );
}
