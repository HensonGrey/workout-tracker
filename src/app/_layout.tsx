import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { Appearance, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CalculatorButton } from '@/components/calculator';
import { DialogHost } from '@/components/dialog';
import { migrateDatabase } from '@/db/migrate-database';
import { getThemeChoice } from '@/theme-choice';
import { darkTheme, lightTheme, ThemePalette, toThemeVariables } from '@/themes';

// Runs before the first render, so the app never opens in the wrong theme.
Appearance.setColorScheme(getThemeChoice());

export default function RootLayout() {
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? darkTheme : lightTheme;
  const baseNavigationTheme = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseNavigationTheme,
    colors: {
      ...baseNavigationTheme.colors,
      primary: theme.accent,
      background: theme.background,
      card: theme.background,
      text: theme.text,
      border: theme.rule,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemePalette.Provider value={theme}>
        <ThemeProvider value={navigationTheme}>
          <View className="flex-1" style={toThemeVariables(theme)}>
            <SQLiteProvider databaseName="workout.db" onInit={migrateDatabase}>
              <Stack screenOptions={{
                headerTransparent: false,
                headerStyle: { backgroundColor: theme.background },
                headerTintColor: theme.muted,
                headerShadowVisible: false,
                headerBackButtonDisplayMode: 'minimal',
                headerTitle: '',
                headerTitleAlign: 'center',
                headerRight: () => <CalculatorButton />,
                contentStyle: { backgroundColor: theme.background },
                statusBarStyle: isDark ? 'light' : 'dark',
              }}>
                <Stack.Screen name="index" options={{ title: 'Training log', headerShown: false }} />
                <Stack.Screen name="edit-program" options={{ presentation: 'modal' }} />
                <Stack.Screen name="edit-day" options={{ presentation: 'modal' }} />
                <Stack.Screen name="edit-exercise" options={{ presentation: 'modal' }} />
                {/* One screen per workout, so a double-tapped Resume can't stack a stale copy that saves sets twice. */}
                <Stack.Screen name="session/[sessionId]" options={{ title: 'Workout' }} getId={({ params }) => params?.sessionId} />
              </Stack>
            </SQLiteProvider>
            <DialogHost />
          </View>
        </ThemeProvider>
      </ThemePalette.Provider>
    </GestureHandlerRootView>
  );
}
