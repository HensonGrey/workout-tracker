import { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';

type MoreMenuAction = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

type MoreMenuProps = {
  accessibilityLabel: string;
  actions: MoreMenuAction[];
  disabled?: boolean;
};

export function MoreMenu({ accessibilityLabel, actions, disabled = false }: MoreMenuProps) {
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        className="min-h-12 min-w-12 items-center justify-center rounded-lg px-2 active:bg-surface">
        <Text className={disabled ? 'text-[17px] text-text-muted' : 'text-[17px] text-text underline'}>
          More
        </Text>
      </Pressable>

      <Modal
        transparent
        visible={open}
        onRequestClose={close}
        onDismiss={() => {
          const action = pendingAction.current;
          pendingAction.current = null;
          action?.();
        }}>
        <SafeAreaView
          accessibilityViewIsModal
          onAccessibilityEscape={close}
          className="flex-1 justify-center bg-black/50 p-4">
          <ScrollView
            className="grow-0 rounded-xl border border-border bg-background"
            contentContainerClassName="gap-2 p-4">
            {actions.map((action) => (
              <Button
                key={action.label}
                label={action.label}
                variant={action.destructive ? 'destructive' : 'secondary'}
                disabled={disabled || action.disabled}
                onPress={() => selectAction(action)}
              />
            ))}
            <Button label="Cancel" variant="secondary" onPress={close} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
