import { type ReactNode, useContext, useRef, useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemePalette, type ThemeTokens, toThemeVariables } from '@/themes';

/** The state behind a `Sheet`. `close(then)` runs `then` once another sheet or screen can open. */
export function useSheet() {
  const [open, setOpen] = useState(false);
  const pending = useRef<(() => void) | undefined>(undefined);

  return {
    open,
    show: () => setOpen(true),
    close: (then?: () => void) => {
      if (!open) return;
      setOpen(false);
      // iOS must dismiss this sheet before it can present another.
      if (Platform.OS === 'ios') pending.current = then;
      else then?.();
    },
    onDismiss: () => {
      const then = pending.current;
      pending.current = undefined;
      then?.();
    },
  };
}

type SheetProps = ReturnType<typeof useSheet> & {
  children: ReactNode;
  /** Shows the sheet in the middle of the screen instead of at the bottom. */
  centered?: boolean;
  /** Overrides the app's theme inside the sheet. */
  theme?: ThemeTokens;
};

/** A dimmed screen with a panel on top; tapping outside the panel closes it. */
export function Sheet({ open, close, onDismiss, children, centered = false, theme }: SheetProps) {
  const appTheme = useContext(ThemePalette);
  const palette = theme ?? appTheme;
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={() => close()} onDismiss={onDismiss}>
      <ThemePalette.Provider value={palette}>
        <View className="flex-1" style={toThemeVariables(palette)}>
          <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={() => close()} className="flex-1 bg-black/60">
            <View className={`flex-1 py-2 ${centered ? 'justify-center px-6' : 'justify-end px-3'}`}>
              <Pressable aria-hidden onPress={() => close()} className="absolute inset-0" />
              {children}
            </View>
          </SafeAreaView>
        </View>
      </ThemePalette.Provider>
    </Modal>
  );
}
