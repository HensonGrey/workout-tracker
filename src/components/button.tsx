import { Pressable, Text } from 'react-native';

import { Icon, type IconName } from '@/components/icon';

type ButtonVariant = 'primary' | 'secondary' | 'destructive';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  icon?: IconName;
};

const styles = {
  primary: { fill: 'bg-accent', text: 'text-on-accent', icon: 'onAccent' },
  secondary: { fill: 'bg-surface border border-rule', text: 'text-text', icon: 'text' },
  destructive: { fill: 'bg-transparent', text: 'text-danger', icon: 'danger' },
  disabled: { fill: 'bg-surface border border-rule', text: 'text-muted', icon: 'muted' },
} as const;

export function Button({ label, onPress, variant = 'primary', disabled = false, icon }: ButtonProps) {
  const style = styles[disabled ? 'disabled' : variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 max-w-full flex-row items-center justify-center gap-2 rounded-control px-4 py-3 active:opacity-80 ${style.fill}`}>
      {icon ? <Icon name={icon} color={style.icon} size={18} /> : null}
      <Text className={`shrink text-center text-body font-semibold ${style.text}`}>{label}</Text>
    </Pressable>
  );
}
