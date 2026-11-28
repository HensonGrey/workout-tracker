import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useContext } from 'react';
import { Pressable } from 'react-native';

import { ThemePalette, type ThemeTokens } from '@/themes';

const names = {
  add: { ios: 'plus', android: 'add' },
  arrow: { ios: 'arrow.right', android: 'arrow_forward' },
  book: { ios: 'books.vertical', android: 'library_books' },
  check: { ios: 'checkmark', android: 'check' },
  close: { ios: 'xmark', android: 'close' },
  trash: { ios: 'trash', android: 'delete' },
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

/** Delete icons are red and larger than the others, so they are easy to spot. */
export function DangerIcon({ name, disabled = false }: { name: IconName; disabled?: boolean }) {
  return <Icon name={name} color={disabled ? 'muted' : 'danger'} size={26} />;
}

type IconButtonProps = {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** `filled` is the screen's primary action and `danger` a delete. */
  variant?: 'plain' | 'filled' | 'danger';
};

export function IconButton({ name, label, onPress, disabled = false, variant = 'plain' }: IconButtonProps) {
  const filled = variant === 'filled';
  const fill = filled ? (disabled ? 'border border-rule bg-surface' : 'bg-accent active:opacity-80') : 'active:bg-tint';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 min-w-12 items-center justify-center rounded-full ${fill}`}>
      {variant === 'danger' ? <DangerIcon name={name} disabled={disabled} /> : (
        <Icon name={name} color={disabled ? 'muted' : filled ? 'onAccent' : 'text'} />
      )}
    </Pressable>
  );
}
