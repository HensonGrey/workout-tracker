import { useContext } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';

import { ThemePalette } from '@/themes';

const label = "Today's note";

type NoteFieldProps = { value: string; disabled: boolean; onChange: (note: string) => void };

/** Today's note as plain words, as big as its text; the negative margins line them up with the page. Enter closes it instead of starting a new line. */
export function NoteField({ value, disabled, onChange }: NoteFieldProps) {
  const theme = useContext(ThemePalette);

  // Some keyboards still type a line break on Enter; pasted ones become spaces.
  function change(text: string) {
    onChange(text.replace(/\s*\n\s*/g, ' '));
    if (text.includes('\n')) Keyboard.dismiss();
  }

  return (
    <View className="-ml-3 -mr-4 max-w-[48%] self-start">
      {/* This hidden copy sizes the field; its wider padding keeps the input from wrapping earlier. */}
      <Text aria-hidden className="min-h-10 px-4 py-2 text-meta opacity-0">{value || label}</Text>
      <TextInput multiline scrollEnabled={false} submitBehavior="blurAndSubmit" returnKeyType="done" hitSlop={8}
        accessibilityLabel={label} placeholder={label} placeholderTextColor={theme.muted} selectionColor={theme.accent}
        editable={!disabled} value={value} onChangeText={change} textAlignVertical="top"
        className="absolute inset-0 px-3 py-2 text-meta text-text" />
    </View>
  );
}
