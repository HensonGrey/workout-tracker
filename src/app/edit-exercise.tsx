import { useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, type TextInputInstance, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { NameForm } from '@/components/name-form';
import { TextField } from '@/components/text-field';
import {
  addExerciseToDay,
  getExerciseSuggestions,
  isSameName,
  listDayExercises,
  updateDayExercise,
  WORKOUT_EXERCISE_LOCK,
} from '@/db/exercises';
import { getTrainingDay } from '@/db/training-days';
import { getSessionInProgress } from '@/db/workout-sessions';
import { useFocusedData } from '@/hooks/use-focused-data';

type Field = 'name' | 'sets' | 'reps' | 'notes';

// The data layer's messages that concern one field; any other error shows above the button.
const errorFields: Partial<Record<string, Field>> = {
  'Name is required.': 'name',
  'This exercise is already on this day.': 'name',
  'Sets must be a whole number of at least 1.': 'sets',
  'Reps are required.': 'reps',
};

// Widths at the default text size, scaled with it so the note wraps below before a value or label clips.
const fieldWidths = { sets: 56, reps: 88, noteMin: 112 };

function isId(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

/** Adds an exercise to the day in `trainingDayId`, or edits the placement of `exerciseId` on it. */
export default function EditExerciseScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ trainingDayId?: string; exerciseId?: string }>();
  const isEdit = params.exerciseId !== undefined;
  const trainingDayId = Number(params.trainingDayId);
  const exerciseId = Number(params.exerciseId);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!isId(trainingDayId)) return null;
    const day = await getTrainingDay(database, trainingDayId);
    if (!day) return null;
    const [placed, running] = await Promise.all([
      listDayExercises(database, trainingDayId),
      isEdit ? getSessionInProgress(database) : null,
    ]);
    const placement = isEdit ? placed.find((exercise) => exercise.id === exerciseId) ?? null : null;
    return { day, placement, workoutLocked: running?.trainingDayId === day.id };
  }, [trainingDayId, exerciseId, isEdit]);
  const { data } = useFocusedData(load);
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [suggestionsShown, setSuggestionsShown] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [error, setError] = useState<{ field?: Field; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const nameRef = useRef<TextInputInstance>(null);
  const setsRef = useRef<TextInputInstance>(null);
  const repsRef = useRef<TextInputInstance>(null);
  const notesRef = useRef<TextInputInstance>(null);
  const { fontScale } = useWindowDimensions();
  const textScale = Math.max(fontScale, 1);

  const placement = data?.placement;
  const name = edits.name ?? placement?.name ?? '';
  const sets = edits.sets ?? (placement ? String(placement.sets) : '');
  const reps = edits.reps ?? placement?.reps ?? '';
  const notes = edits.notes ?? placement?.notes ?? '';
  const nameChanged = !!placement && !!name.trim() && !isSameName(placement.name, name);
  const missing = data === null
    ? 'Training day not found.'
    : isEdit && data?.placement === null ? 'Exercise not found on this day.' : null;

  useEffect(() => {
    if (!suggestionsShown) return;
    let current = true;
    getExerciseSuggestions(db, name, trainingDayId).then(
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
  }, [db, name, suggestionsShown, trainingDayId]);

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

  function returnToDay() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/day/[dayId]', params: { dayId: String(trainingDayId) } });
  }

  async function saveExercise() {
    if (!data || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const input = { name, sets: Number(sets), reps, notes };
      if (isEdit) {
        await updateDayExercise(db, trainingDayId, exerciseId, input);
      } else {
        await addExerciseToDay(db, trainingDayId, input);
      }
      returnToDay();
    } catch (saveError) {
      // Unlocked only on failure: after a save the form is closing, and a second save would go back twice.
      savingRef.current = false;
      setSaving(false);
      const message = (saveError as Error).message;
      const field = errorFields[message];
      setError({ field, message });
      AccessibilityInfo.announceForAccessibility(message);
      if (field) focusField(field);
    }
  }

  return (
    <NameForm title={isEdit ? 'Edit exercise' : 'New exercise'}>
      {missing ? (
        <Text className="text-body text-text">{missing}</Text>
      ) : data ? (
        <>
          <View className="gap-2">
            <TextField
              ref={nameRef}
              label="Exercise name"
              placeholder="e.g. Squat"
              value={name}
              onChangeText={(text) => change('name', text)}
              error={error?.field === 'name' ? error.message : null}
              editable={!data.workoutLocked}
              autoFocus={!isEdit}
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
            {data.workoutLocked ? <Text className="text-meta text-muted">{WORKOUT_EXERCISE_LOCK}</Text> : null}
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
          {error && !error.field ? (
            <Text accessibilityRole="alert" className="text-meta text-danger">{error.message}</Text>
          ) : null}
          <Button label={isEdit ? 'Save changes' : 'Add exercise'} disabled={saving} onPress={saveExercise} />
        </>
      ) : null}
    </NameForm>
  );
}
