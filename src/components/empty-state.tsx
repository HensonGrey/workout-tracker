import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { type IconName } from '@/components/icon';

type EmptyStateProps = {
  title: string;
  message?: string;
  actionLabel: string;
  icon?: IconName;
  onAction: () => void;
};

export function EmptyState({ title, message, actionLabel, icon, onAction }: EmptyStateProps) {
  return (
    <View className="items-start rounded-cover bg-tint p-5">
      <Text accessibilityRole="header" className="text-heading font-semibold tracking-tight text-text">
        {title}
      </Text>
      {message ? <Text className="mt-2 text-body text-muted">{message}</Text> : null}
      <View className="mt-6 max-w-full">
        <Button label={actionLabel} icon={icon} onPress={onAction} />
      </View>
    </View>
  );
}
