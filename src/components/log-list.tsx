import { type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';

export function ActiveLabel() {
  return (
    <View className="max-w-full flex-row items-center gap-1 self-start rounded-full bg-tint px-3 py-1">
      <Icon name="check" size={16} color="accent" />
      <Text className="shrink text-meta font-semibold text-accent">Active</Text>
    </View>
  );
}

export function DayRow({ index, name, children }: { index: number; name: string; children?: ReactNode }) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 border-b border-rule py-3">
      <Text className="min-w-[32px] text-meta font-semibold tabular-nums text-muted">
        {String(index + 1).padStart(2, '0')}
      </Text>
      <Text className="flex-1 text-row font-semibold text-text">{name}</Text>
      {children}
    </View>
  );
}

export function AddFooter({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <View className="w-full max-w-[640px] self-center bg-background px-5 py-3">
      <Button label={label} icon="add" disabled={disabled} onPress={onPress} />
    </View>
  );
}
