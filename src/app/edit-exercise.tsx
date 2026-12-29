import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, type TextInputInstance, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { NameForm } from '@/components/name-form';
import { TextField } from '@/components/text-field';
import { checkExercise, getExerciseSuggestions, isSameName, WORKOUT_EXERCISE_LOCK } from '@/db/exercises';
import { getExerciseForm } from '@/exercise-form';

type Field = 'name' | 'sets' | 'reps' | 'notes';

// Which field each message of checkExercise concerns.
const errorFields: Record<string, Field> = {
  'Name is required.': 'name',
  'This exercise is already on this day.': 'name',
  'Sets must be a whole number of at least 1.': 'sets',
  'Reps are required.': 'reps',
};

// Widths at the default text size, scaled with it so the note wraps below before a value or label clips.
const fieldWidths = { sets: 56, reps: 88, noteMin: 112 };

/** Adds or edits an exercise in the day screen's draft, which saves it with the rest of the day. */
export default function EditExerciseScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const [form] = useState(getExerciseForm);
  const placement = form?.exercise;
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [suggestionsShown, setSuggestionsShown] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [error, setError] = useState<{ field: Field; message: string } | null>(null);
  const savedRef = useRef(false);
  const nameRef = useRef<TextInputInstance>(null);
  const setsRef = useRef<TextInputInstance>(null);
  const repsRef = useRef<TextInputInstance>(null);
  const notesRef = useRef<TextInputInstance>(null);
  const { fontScale } = useWindowDimensions();
  const textScale = Math.max(fontScale, 1);

  const name = edits.name ?? placement?.name ?? '';
  const sets = edits.sets ?? (placement ? String(placement.sets) : '');
  const reps = edits.reps ?? placement?.reps ?? '';
  const notes = edits.notes ?? placement?.notes ?? '';
  const nameChanged = !!placement && !!name.trim() && !isSameName(placement.name, name);
  useEffect(() => {
    if (!suggestionsShown || !form) return;
    let current = true;
    getExerciseSuggestions(db, name, form.others.map((exercise) => exercise.name)).then(
      (result) => {
        if (current) setSuggestions(result);
      },
      () => {
        if (current) setSuggestions([]);
      },
    );
    return () => {
      current = false;
    };
  }, [db, form, name, suggestionsShown]);

  function change(field: Field, text: string) {
    setEdits((current) => ({ ...current, [field]: text }));
    setError(null);
    if (field === 'name') setSuggestionsShown(true);
  }

  function pickSuggestion(suggestion: string) {
    change('name', suggestion);
    setSuggestionsShown(false);
    setsRef.current?.focus();
  }

  function focusField(field: Field) {
    const refs = { name: nameRef, sets: setsRef, reps: repsRef, notes: notesRef };
    refs[field].current?.focus();
  }

  function saveExercise() {
    // The keyboard's Done and the button can both fire, and a second save would go back twice.
    if (!form || savedRef.current) return;
    try {
      const saved = checkExercise({ name, sets: Number(sets), reps, notes }, form.others);
      savedRef.current = true;
      // A new row gets an id below every stored and drafted one.
      form.onSave({ ...saved, id: placement?.id ?? Math.min(0, ...form.others.map(({ id }) => id)) - 1 });
      router.back();
    } catch (cause) {
      const { message } = cause as Error;
      const field = errorFields[message];
      setError({ field, message });
      AccessibilityInfo.announceForAccessibility(message);
      focusField(field);
    }
  }

  return (
    <NameForm title={placement ? 'Edit exercise' : 'New exercise'}>
      {form ? (
        <>
          <View className="gap-2">
            <TextField
              ref={nameRef}
              label="Exercise name"
              placeholder="e.g. Squat"
              value={name}
              onChangeText={(text) => change('name', text)}
              error={error?.field === 'name' ? error.message : null}
              editable={!form.nameLocked}
              autoFocus={!placement}
              autoCorrect={false}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setsRef.current?.focus()}
            />
            {suggestionsShown && suggestions.length ? (
              <View>
                {suggestions.map((suggestion) => (
                  <Pressable
                    key={suggestion}
                    accessibilityRole="button"
                    accessibilityHint="Fills in the name"
                    onPress={() => pickSuggestion(suggestion)}
                    className="min-h-12 justify-center border-b border-rule py-3 active:bg-tint">
                    <Text className="text-body text-text">{suggestion}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {form.nameLocked ? <Text className="text-meta text-muted">{WORKOUT_EXERCISE_LOCK}</Text> : null}
            {nameChanged ? (
              <Text accessibilityLiveRegion="polite" className="text-meta text-muted">
                A different name is a different exercise, with its own history.
              </Text>
            ) : null}
          </View>
          <View className="gap-2">
            <View className="flex-row flex-wrap items-end gap-x-4 gap-y-5">
              <View className="max-w-full flex-row items-end gap-2">
                <View className="shrink" style={{ width: fieldWidths.sets * textScale }}>
                  <TextField
                    ref={setsRef}
                    label="Sets"
                    placeholder="3"
                    keyboardType="number-pad"
                    value={sets}
                    onChangeText={(text) => change('sets', text)}
                    invalid={error?.field === 'sets'}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => repsRef.current?.focus()}
                  />
                </View>
                {/* The padding matches the inputs' padding and border, so the sign sits on their centre line. */}
                <View aria-hidden className="min-h-14 justify-center py-[14px]">
                  <Text className="text-body text-muted">×</Text>
                </View>
                <View className="shrink" style={{ width: fieldWidths.reps * textScale }}>
                  <TextField
                    ref={repsRef}
                    label="Reps"
                    placeholder="8-12"
                    keyboardType="numbers-and-punctuation"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={reps}
                    onChangeText={(text) => change('reps', text)}
                    invalid={error?.field === 'reps'}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => notesRef.current?.focus()}
                  />
                </View>
              </View>
              <View className="flex-1" style={{ minWidth: fieldWidths.noteMin * textScale }}>
                <TextField
                  ref={notesRef}
                  label="Note"
                  placeholder="@90%"
                  value={notes}
                  onChangeText={(text) => change('notes', text)}
                  returnKeyType="done"
                  onSubmitEditing={saveExercise}
                />
              </View>
            </View>
            {error?.field === 'sets' || error?.field === 'reps' ? (
              <Text accessibilityRole="alert" className="text-meta text-danger">{error.message}</Text>
            ) : null}
          </View>
          <Button label={placement ? 'Update exercise' : 'Add exercise'} onPress={saveExercise} />
        </>
      ) : <Text className="text-body text-text">Open this form from a training day.</Text>}
    </NameForm>
  );
}
