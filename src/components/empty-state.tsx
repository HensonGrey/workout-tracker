import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { type IconName } from '@/components/icon';

type EmptyStateProps = {
  title?: string;
  detail?: string;
  actionLabel: string;
  icon?: IconName;
  onAction: () => void;
};

export function EmptyState({ title, detail, actionLabel, icon, onAction }: EmptyStateProps) {
  return (
    <View className="items-start">
      {title ? <Text accessibilityRole="header" className="mb-2 text-heading font-semibold text-text">{title}</Text> : null}
      {detail ? <Text className="text-body text-muted">{detail}</Text> : null}
      <View className="mt-4 max-w-full">
        <Button label={actionLabel} icon={icon} onPress={onAction} />
      </View>
    </View>
  );
}
