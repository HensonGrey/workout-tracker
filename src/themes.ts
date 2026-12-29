import { vars } from 'nativewind';
import { createContext } from 'react';

export const lightTheme = {
  background: '#FFFFFF',
  surface: '#EEF1F2',
  tint: '#E1E5E8',
  rule: '#D5DADD',
  outline: '#646B71',
  text: '#1D2023',
  muted: '#545B61',
  accent: '#23704A',
  onAccent: '#FFFFFF',
  danger: '#B3363A',
};

export type ThemeTokens = typeof lightTheme;

export const darkTheme: ThemeTokens = {
  background: '#2B2E32',
  surface: '#383C41',
  tint: '#464B50',
  rule: '#50565C',
  outline: '#A9B0B6',
  text: '#F6F7F8',
  muted: '#C7CCD1',
  accent: '#9BDDB0',
  onAccent: '#12291B',
  danger: '#FFB0AB',
};

export const ThemePalette = createContext<ThemeTokens>(lightTheme);

export function toRgbChannels(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`;
}

export function toThemeVariables(theme: ThemeTokens) {
  return vars({
    '--background': toRgbChannels(theme.background),
    '--surface': toRgbChannels(theme.surface),
    '--tint': toRgbChannels(theme.tint),
    '--rule': toRgbChannels(theme.rule),
    '--outline': toRgbChannels(theme.outline),
    '--text': toRgbChannels(theme.text),
    '--muted': toRgbChannels(theme.muted),
    '--accent': toRgbChannels(theme.accent),
    '--on-accent': toRgbChannels(theme.onAccent),
    '--danger': toRgbChannels(theme.danger),
  });
}
