import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { type IconName } from '@/components/icon';

type EmptyStateProps = {
  title: string;
  actionLabel: string;
  icon?: IconName;
  onAction: () => void;
};

export function EmptyState({ title, actionLabel, icon, onAction }: EmptyStateProps) {
  return (
    <View className="items-start rounded-cover bg-tint p-5">
      <Text accessibilityRole="header" className="text-heading font-semibold tracking-tight text-text">
        {title}
      </Text>
      <View className="mt-6 max-w-full">
        <Button label={actionLabel} icon={icon} onPress={onAction} />
      </View>
    </View>
  );
}
