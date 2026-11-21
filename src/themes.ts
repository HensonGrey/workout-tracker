import { vars } from 'nativewind';
import { createContext } from 'react';

export const lightTheme = {
  background: '#F7F6F0',
  surface: '#FFFFFF',
  tint: '#E4ECD9',
  rule: '#D2D6C9',
  outline: '#788171',
  text: '#20251F',
  muted: '#555F54',
  accent: '#28573E',
  onAccent: '#FFFFFF',
  danger: '#A43135',
};

export type ThemeTokens = typeof lightTheme;

export const darkTheme: ThemeTokens = {
  background: '#171B17',
  surface: '#222821',
  tint: '#303C2B',
  rule: '#414B3E',
  outline: '#83917D',
  text: '#F4F5EA',
  muted: '#B6BDB0',
  accent: '#C6E39A',
  onAccent: '#1A271A',
  danger: '#FFA5A0',
};

export const sageTheme: ThemeTokens = {
  ...lightTheme,
  background: '#EFF3ED',
  surface: '#FBFDF9',
  tint: '#D7E7D8',
  rule: '#C9D5C8',
  outline: '#708271',
  text: '#1C3025',
  muted: '#4E6355',
  accent: '#285E48',
};

export const sandTheme: ThemeTokens = {
  ...lightTheme,
  background: '#F7F1E5',
  surface: '#FFFCF6',
  tint: '#F0DFC2',
  rule: '#DAD0BF',
  outline: '#88755E',
  text: '#33291E',
  muted: '#675B4C',
  accent: '#834622',
};

export const plumTheme: ThemeTokens = {
  ...darkTheme,
  background: '#221C23',
  surface: '#2D252E',
  tint: '#433345',
  rule: '#504451',
  outline: '#9C899F',
  text: '#FAEFF8',
  muted: '#CAB9CA',
  accent: '#E6BCE1',
  onAccent: '#312032',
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
