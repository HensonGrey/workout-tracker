import { useContext, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { calculate, type CalculatorState, formatResult, pressKey } from '@/calculator';
import { IconButton } from '@/components/icon';
import { Sheet, useSheet } from '@/components/sheet';
import { darkTheme, lightTheme, ThemePalette } from '@/themes';

const keys = [
  ['C', '⌫', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

const keyLabels: Partial<Record<string, string>> = {
  C: 'Clear', '⌫': 'Delete', '÷': 'Divide', '×': 'Multiply', '−': 'Minus', '+': 'Plus', '=': 'Equals', '.': 'Decimal point',
};

/** The calculator icon for a screen's top right corner, with the sheet it opens. */
export function CalculatorButton() {
  const sheet = useSheet();
  // The opposite theme makes the calculator stand out from the screen behind it.
  const theme = useContext(ThemePalette) === darkTheme ? lightTheme : darkTheme;
  const [state, setState] = useState<CalculatorState>({ text: '', done: false });
  const result = calculate(state.text);

  return (
    <>
      <IconButton name="calculator" label="Calculator" expanded={sheet.open} onPress={sheet.show} />
      <Sheet {...sheet} theme={theme}>
        <View className="w-full max-w-[420px] gap-2 self-center rounded-cover bg-background p-5">
          <View className="flex-row items-center justify-between">
            <Text accessibilityRole="header" className="text-heading font-semibold text-text">Calculator</Text>
            <IconButton name="close" label="Close calculator" onPress={() => sheet.close()} />
          </View>
          <View className="mb-2 rounded-control bg-surface px-4 py-3">
            <Text numberOfLines={2} className="min-h-8 text-right text-row tabular-nums text-muted">{state.text}</Text>
            {/* Selectable, so a result can be copied into a weight or a note. */}
            <Text selectable accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit
              className="text-right text-display font-semibold tabular-nums text-text">
              {state.text === '' ? '0' : Number.isNaN(result) ? '—' : formatResult(result)}
            </Text>
          </View>
          {keys.map((row) => (
            <View key={row[0]} className="flex-row gap-2">
              {row.map((key) => (
                <Pressable key={key} accessibilityRole="button" accessibilityLabel={keyLabels[key] ?? key}
                  onPress={() => setState((current) => pressKey(current, key))}
                  className={`min-h-14 items-center justify-center rounded-control active:opacity-60 ${
                    key === 'C' || key === '0' ? 'flex-[2]' : 'flex-1'
                  } ${/[\d.]/.test(key) ? 'bg-rule' : /[C⌫]/.test(key) ? 'border border-outline' : 'bg-accent'}`}>
                  <Text className={`text-row font-semibold ${/[\d.C⌫]/.test(key) ? 'text-text' : 'text-on-accent'}`}>{key}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      </Sheet>
    </>
  );
}
