import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Sheet, type useSheet } from '@/components/sheet';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '@/theme-choice';

const choices: { value: ThemeChoice; label: string; detail?: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'System', detail: 'Same as your phone' },
];

/** Switches between light, dark and the phone's own setting. */
export function ThemeSheet(sheet: ReturnType<typeof useSheet>) {
  const [choice, setChoice] = useState(getThemeChoice);

  return (
      <Sheet {...sheet}>
        <View className="w-full max-w-[640px] self-center rounded-cover bg-background p-5">
          <Text accessibilityRole="header" className="mb-3 text-heading font-semibold text-text">Theme</Text>
          {choices.map(({ value, label, detail }) => (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: value === choice }}
              accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
              onPress={() => { setThemeChoice(value); setChoice(value); }}
              className="min-h-14 flex-row items-center justify-between gap-3 py-3 active:bg-tint">
              <View className="shrink">
                <Text className="text-body text-text">{label}</Text>
                {detail ? <Text className="text-meta text-muted">{detail}</Text> : null}
              </View>
              {value === choice ? <Icon name="check" color="accent" /> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
  );
}
