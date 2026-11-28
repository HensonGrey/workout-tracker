import { Pressable, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { type IconName } from '@/components/icon';

const plates = [
  { left: 60, height: 100, width: 44 },
  { left: 88, height: 88, width: 38 },
  { left: 113, height: 66, width: 30 },
];

function PlateArt({ compact = false }: { compact?: boolean }) {
  return (
    <View aria-hidden pointerEvents="none" className={compact ? 'h-[76px] w-[124px] overflow-hidden' : 'h-[116px] overflow-hidden'}>
      <View className={`absolute h-[108px] w-[212px] -rotate-12 justify-center ${
        compact ? '-right-[50px] -top-4 scale-[0.65]' : '-right-6 top-1'
      }`}>
        <View className="absolute h-[8px] w-full rounded-full bg-accent" />
        {plates.map(({ left, height, width }) => (
          <View
            key={left}
            className="absolute justify-center rounded-full bg-accent"
            style={{ left, top: (108 - height) / 2, height, width: width + 9 }}>
            <View
              className="h-full self-end items-center justify-center rounded-full border-2 border-accent bg-tint"
              style={{ width }}>
              <View className="h-2/3 w-2/3 items-center justify-center rounded-full border border-accent">
                <View className="h-3 w-2 rounded-full bg-accent" />
              </View>
            </View>
          </View>
        ))}
        <View className="absolute left-[133px] h-[9px] w-[85px] rounded-full border border-accent bg-tint" />
      </View>
    </View>
  );
}

type ProgramCoverProps = {
  active?: boolean;
  onOpen?: () => void;
  title: string;
  detail: string;
  action?: { label: string; icon: IconName; onPress: () => void };
};

export function ProgramCover({ active, title, detail, action, onOpen }: ProgramCoverProps) {
  const content = (
    <View className="overflow-hidden rounded-cover bg-tint">
      {active ? (
        <View className="flex-row flex-wrap items-center justify-between gap-1 pl-5">
          <Text className="shrink py-3 text-meta font-semibold text-accent">Active program</Text>
          <PlateArt compact />
        </View>
      ) : <PlateArt />}
      <View className="items-start px-5 pb-6 pt-2">
        <Text accessibilityRole="header" className="text-display font-bold tracking-tight text-text">{title}</Text>
        <Text className="mt-2 text-body text-muted">{detail}</Text>
        {action ? <View className="mt-6 max-w-full"><Button {...action} /></View> : null}
      </View>
    </View>
  );
  return onOpen ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Active program, ${title}, ${detail}`}
      accessibilityHint="Opens program details"
      onPress={onOpen}
      className="rounded-cover active:opacity-80">
      {content}
    </Pressable>
  ) : content;
}
