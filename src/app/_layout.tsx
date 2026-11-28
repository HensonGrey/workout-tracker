import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { migrateDatabase } from '@/db/migrate-database';
import { darkTheme, lightTheme, ThemePalette, toThemeVariables } from '@/themes';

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
                headerTintColor: theme.text,
                headerShadowVisible: false,
                headerBackButtonDisplayMode: 'minimal',
                headerTitle: '',
                contentStyle: { backgroundColor: theme.background },
                statusBarStyle: isDark ? 'light' : 'dark',
              }}>
                <Stack.Screen name="index" options={{ title: 'Training log', headerShown: false }} />
                <Stack.Screen name="edit-program" options={{ presentation: 'modal' }} />
                <Stack.Screen name="edit-day" options={{ presentation: 'modal' }} />
                <Stack.Screen name="edit-exercise" options={{ presentation: 'modal' }} />
              </Stack>
            </SQLiteProvider>
          </View>
        </ThemeProvider>
      </ThemePalette.Provider>
    </GestureHandlerRootView>
  );
}
