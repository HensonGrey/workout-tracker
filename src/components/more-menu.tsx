import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { IconButton } from '@/components/icon';

type MoreMenuAction = {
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
  const [open, setOpen] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);

  function close() {
    setOpen(false);
  }

  function selectAction(action: MoreMenuAction) {
    close();
    if (Platform.OS === 'ios') {
      // iOS must dismiss the menu before presenting another modal or alert.
      pendingAction.current = action.onPress;
    } else {
      action.onPress();
    }
  }

  return (
    <>
      <IconButton
        name="more"
        label={`More actions for ${title}`}
        expanded={open}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />

      <Modal
        transparent
        visible={open}
        animationType="fade"
        onRequestClose={close}
        onDismiss={() => {
          const action = pendingAction.current;
          pendingAction.current = null;
          action?.();
        }}>
        <SafeAreaView
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          className="flex-1 justify-end bg-black/50 px-3 py-2">
          <Pressable aria-hidden onPress={close} className="absolute inset-0" />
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
                  onPress={() => selectAction(action)}
                  className="min-h-14 flex-row flex-wrap items-center justify-between gap-2 border-t border-rule py-3 active:bg-tint">
                  <Text className={`shrink text-body font-medium ${action.destructive ? 'text-danger' : 'text-text'}`}>
                    {action.label}
                  </Text>
                  {unavailable ? <Text className="text-meta text-muted">Unavailable</Text> : null}
                </Pressable>
              );
            })}
            <View className="mt-3">
              <Button label="Cancel" variant="secondary" onPress={close} />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
