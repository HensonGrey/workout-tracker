import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon';
import { Sheet, useSheet } from '@/components/sheet';

export type MoreMenuAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

type MoreMenuProps = {
  title: string;
  actions: MoreMenuAction[];
  disabled?: boolean;
};

export function MoreMenu({ title, actions, disabled = false }: MoreMenuProps) {
  const sheet = useSheet();

  return (
    <>
      <IconButton name="more" label={`More actions for ${title}`} expanded={sheet.open} disabled={disabled} onPress={sheet.show} />
      <Sheet {...sheet}>
        <ScrollView
          className="w-full max-w-[640px] grow-0 self-center rounded-cover bg-background"
          contentContainerClassName="p-5">
          <Text accessibilityRole="header" className="mb-3 text-heading font-semibold text-text">{title}</Text>
          {actions.map((action) => {
            const unavailable = disabled || action.disabled;
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityState={{ disabled: unavailable }}
                disabled={unavailable}
                onPress={() => sheet.close(action.onPress)}
                className="min-h-14 flex-row flex-wrap items-center justify-between gap-2 py-3 active:bg-tint">
                <Text className={`shrink text-body ${action.destructive ? 'text-danger' : 'text-text'}`}>
                  {action.label}
                </Text>
                {unavailable ? <Text className="text-meta text-muted">Unavailable</Text> : null}
              </Pressable>
            );
          })}
          <View className="mt-3">
            <Button label="Cancel" variant="secondary" onPress={() => sheet.close()} />
          </View>
        </ScrollView>
      </Sheet>
    </>
  );
}
