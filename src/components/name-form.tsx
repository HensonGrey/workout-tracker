import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon';

/** `footer` stays at the bottom of the screen, above an open keyboard. */
export function NameForm({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const router = useRouter();

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{
        title,
        headerBackVisible: false,
        headerRight: () => <IconButton name="close" label="Close form" onPress={close} />,
      }} />
      <FormKeyboardView liftFooter={!!footer}>
        <ScrollView
          className="flex-1"
          contentContainerClassName="w-full max-w-[640px] grow gap-5 self-center px-5 pb-8 pt-2"
          automaticallyAdjustKeyboardInsets={!footer}
          keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" className="mb-2 text-heading font-semibold text-text">
            {title}
          </Text>
          {children}
        </ScrollView>
        {footer ? <View className="w-full max-w-[640px] self-center px-5 py-3">{footer}</View> : null}
      </FormKeyboardView>
    </SafeAreaView>
  );
}

export function FormKeyboardView({ children, liftFooter = false }: { children: ReactNode; liftFooter?: boolean }) {
  const headerHeight = useHeaderHeight();
  // iOS forms adjust their scroll insets, while the workout needs to lift its footer with the keyboard.
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'android' || liftFooter ? 'padding' : undefined}
      keyboardVerticalOffset={headerHeight}
      className="flex-1">
      {children}
    </KeyboardAvoidingView>
  );
}
