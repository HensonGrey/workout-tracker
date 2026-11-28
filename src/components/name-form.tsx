import { Stack, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/icon';

export function NameForm({ title, children }: { title: string; children: ReactNode }) {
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
      <FormKeyboardView>
        <ScrollView
          className="flex-1"
          contentContainerClassName="w-full max-w-[640px] gap-5 self-center px-5 pb-8 pt-2"
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" className="mb-2 text-display font-bold tracking-tight text-text">
            {title}
          </Text>
          {children}
        </ScrollView>
      </FormKeyboardView>
    </SafeAreaView>
  );
}

export function FormKeyboardView({ children }: { children: ReactNode }) {
  const headerHeight = useHeaderHeight();
  // Edge-to-edge Android needs keyboard padding while iOS adjusts the scroll insets.
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'android' ? 'padding' : undefined}
      keyboardVerticalOffset={headerHeight}
      className="flex-1">
      {children}
    </KeyboardAvoidingView>
  );
}
