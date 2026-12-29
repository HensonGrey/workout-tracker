import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useContext } from 'react';
import { Pressable, View } from 'react-native';

import { ThemePalette, type ThemeTokens } from '@/themes';

const names = {
  add: { ios: 'plus', android: 'add' },
  arrow: { ios: 'arrow.right', android: 'arrow_forward' },
  calculator: { ios: 'plus.forwardslash.minus', android: 'calculate' },
  book: { ios: 'books.vertical', android: 'library_books' },
  check: { ios: 'checkmark', android: 'check' },
  close: { ios: 'xmark', android: 'close' },
  minus: { ios: 'minus', android: 'remove' },
  bodyWeight: { ios: 'scalemass', android: 'monitor_weight' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
  theme: { ios: 'circle.lefthalf.filled', android: 'contrast' },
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
  expanded?: boolean;
  /** `filled` sits on a soft circle and `danger` is a delete. */
  variant?: 'plain' | 'filled' | 'danger';
};

export function IconButton({ name, label, onPress, disabled = false, expanded, variant = 'plain' }: IconButtonProps) {
  const fill = variant === 'filled' ? 'bg-surface active:bg-tint' : 'active:bg-tint';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 min-w-12 items-center justify-center rounded-full ${fill}`}>
      {variant === 'danger' ? <DangerIcon name={name} disabled={disabled} /> : (
        <View className={disabled ? 'opacity-40' : ''}><Icon name={name} color="muted" /></View>
      )}
    </Pressable>
  );
}
