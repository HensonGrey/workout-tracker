import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useContext } from 'react';
import { Pressable } from 'react-native';

import { ThemePalette, type ThemeTokens } from '@/themes';

const names = {
  add: { ios: 'plus', android: 'add' },
  arrow: { ios: 'arrow.right', android: 'arrow_forward' },
  book: { ios: 'books.vertical', android: 'library_books' },
  check: { ios: 'checkmark', android: 'check' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  close: { ios: 'xmark', android: 'close' },
  edit: { ios: 'pencil', android: 'edit' },
  grip: { ios: 'line.3.horizontal', android: 'drag_indicator' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
} satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof names;

export function Icon({ name, color = 'text', size = 20 }: {
  name: IconName;
  color?: keyof ThemeTokens;
  size?: number;
}) {
  const theme = useContext(ThemePalette);
  return <SymbolView aria-hidden name={names[name]} size={size} tintColor={theme[color]} />;
}

type IconButtonProps = {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  expanded?: boolean;
};

export function IconButton({ name, label, onPress, disabled = false, expanded }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-12 min-w-12 items-center justify-center rounded-full active:bg-tint">
      <Icon name={name} color={disabled ? 'muted' : 'text'} />
    </Pressable>
  );
}
