import { useContext } from 'react';
import { Text, TextInput, useWindowDimensions, View } from 'react-native';

import { isUnfinished, isValidReps, type SetRow, suggestedKg, withReps } from '@/set-rows';
import { ThemePalette } from '@/themes';
import { parseKg } from '@/workout-values';

type WorkoutSetProps = {
  rows: SetRow[];
  index: number;
  disabled: boolean;
  /** Marks what is still missing in red. */
  check: boolean;
  onChange: (row: SetRow) => void;
};

const widths = { kg: 84, reps: 64 };

/** Field widths grow with the text, up to what fits on one line of a phone. */
function useFieldWidths() {
  const scale = Math.min(useWindowDimensions().fontScale, 1.7);
  return { kg: widths.kg * scale, reps: widths.reps * scale };
}

/** The units above the columns, so the rows hold only numbers. Screen readers hear them on each field. */
export function SetHeadings() {
  const width = useFieldWidths();
  return (
    <View aria-hidden className="flex-row justify-end gap-3">
      <Text className="text-center text-meta text-muted" style={{ width: width.kg }}>kg</Text>
      <Text className="text-body opacity-0">×</Text>
      <Text className="text-center text-meta text-muted" style={{ width: width.reps }}>reps</Text>
    </View>
  );
}

/** One set on one line: its number, then weight × reps. */
export function WorkoutSet({ rows, index, disabled, check, onChange }: WorkoutSetProps) {
  const theme = useContext(ThemePalette);
  const width = useFieldWidths();
  const row = rows[index];
  const number = index + 1;
  // A weight alone is just waiting for its reps, so only a row with reps can be wrong.
  const invalid = isUnfinished(row) && !!row.reps.trim();
  // A hint is paler and thinner, so it never passes for a typed value.
  const fieldClass = (value: string, valid: boolean) => `min-h-[44px] rounded-lg border bg-surface px-1 py-1 text-center text-body tabular-nums text-text ${
    value ? 'font-medium' : 'font-normal'} ${(check || invalid) && !valid ? 'border-danger' : 'border-surface focus:border-accent'}`;
  const input = {
    editable: !disabled,
    selectTextOnFocus: true,
    returnKeyType: 'done',
    placeholderTextColor: theme.outline,
    selectionColor: theme.accent,
    hitSlop: 4,
  } as const;

  return (
    <View className="py-1">
      <View className="flex-row items-center gap-3">
        <Text accessibilityLabel={`Set ${number}`} className="grow text-body tabular-nums text-muted">{number}</Text>
        <TextInput {...input} accessibilityLabel={`Set ${number}, weight in kilograms`} className={fieldClass(row.weight, Number.isFinite(parseKg(row.weight)))} keyboardType="decimal-pad"
          style={{ width: width.kg }} placeholder={suggestedKg(rows, index)} value={row.weight}
          onChangeText={(weight) => onChange({ ...row, weight })} />
        <Text aria-hidden className="text-body text-muted">×</Text>
        <TextInput {...input} accessibilityLabel={`Set ${number}, reps`} className={fieldClass(row.reps, isValidReps(row.reps))} keyboardType="number-pad"
          style={{ width: width.reps }} placeholder={row.last ? String(row.last.reps) : ''} value={row.reps}
          onChangeText={(reps) => onChange(withReps(rows, index, reps))} />
      </View>
      {invalid ? (
        <Text accessibilityRole="alert" className="pt-1 text-right text-meta text-danger">
          {row.weight.trim() ? 'Check the kg and reps.' : 'Enter the kg, or 0.'}
        </Text>
      ) : null}
    </View>
  );
}
