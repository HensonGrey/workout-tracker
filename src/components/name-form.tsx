import { Stack, useRouter } from 'expo-router';
import { type ReactNode } from 'react';
import { ScrollView, Text } from 'react-native';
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
    </SafeAreaView>
  );
}
