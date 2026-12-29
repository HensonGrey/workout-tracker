import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';

/** `auto` follows the phone's own light or dark setting. */
export type ThemeChoice = 'light' | 'dark' | 'auto';

export function getThemeChoice(): ThemeChoice {
  const saved = Storage.getItemSync('theme');
  return saved === 'light' || saved === 'dark' ? saved : 'auto';
}

export function setThemeChoice(choice: ThemeChoice) {
  Storage.setItemSync('theme', choice);
  Appearance.setColorScheme(choice);
}
