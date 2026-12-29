import { Pressable, Text } from 'react-native';

import { Icon, type IconName } from '@/components/icon';

type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'text' | 'textAccent';

type ButtonProps = {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  expanded?: boolean;
  icon?: IconName;
};

const styles = {
  primary: { fill: 'bg-accent', text: 'text-on-accent', icon: 'onAccent' },
  secondary: { fill: 'bg-surface', text: 'text-text', icon: 'text' },
  destructive: { fill: 'bg-danger', text: 'text-on-accent', icon: 'onAccent' },
  // Just words, for the actions that should not draw the eye.
  text: { fill: '', text: 'text-muted', icon: 'muted' },
  textAccent: { fill: '', text: 'text-accent', icon: 'accent' },
  disabled: { fill: 'bg-surface', text: 'text-muted', icon: 'muted' },
} as const;

export function Button({ label, accessibilityLabel = label, onPress, variant = 'primary', disabled = false, expanded, icon }: ButtonProps) {
  const style = styles[!disabled ? variant : styles[variant].fill ? 'disabled' : 'text'];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 max-w-full flex-row items-center justify-center gap-2 rounded-control px-4 py-3 active:opacity-80 ${style.fill}`}>
      {icon ? <Icon name={icon} color={style.icon} size={18} /> : null}
      <Text className={`shrink text-center text-body font-semibold ${style.text}`}>{label}</Text>
    </Pressable>
  );
}
