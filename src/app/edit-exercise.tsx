import { useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, type TextInputInstance, View } from 'react-native';

import { Button } from '@/components/button';
import { NameForm } from '@/components/name-form';
import { TextField } from '@/components/text-field';
import type { Exercise } from '@/db/entities';
import {
  addExerciseToDay,
  type ExerciseSuggestions,
  getDayExercise,
  getExerciseSuggestions,
  updateDayExercise,
} from '@/db/exercises';
import { getTrainingDay } from '@/db/training-days';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatPrescription } from '@/prescription';

type Field = 'name' | 'sets' | 'reps' | 'notes';
type FormValues = { name: string; sets: string; reps: string };
type Suggestion = { kind: 'exercise'; exercise: Exercise } | { kind: 'name'; name: string };

// The data layer's messages that concern one field; any other error shows above the button.
const errorFields: Partial<Record<string, Field>> = {
  'Name is required.': 'name',
  'This exercise is already on this day.': 'name',
  'Sets must be a whole number of at least 1.': 'sets',
  'Reps are required.': 'reps',
};

const maxSuggestions = 5;

function isId(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

// These follow the data layer's identity rules, so the history notice only appears for a real change.
function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeReps(reps: string) {
  return reps.trim().replace(/\s+/g, ' ').replace(/\s*[-–—]\s*/g, '-');
}

function isSamePrescription(exercise: Exercise, values: FormValues) {
  return normalizeName(exercise.name) === normalizeName(values.name)
    && exercise.sets === Number(values.sets)
    && normalizeReps(exercise.reps) === normalizeReps(values.reps);
}

function pickSuggestions(suggestions: ExerciseSuggestions, values: FormValues): Suggestion[] {
  const typedName = normalizeName(values.name);
  const programNames = new Set(suggestions.programExercises.map((exercise) => normalizeName(exercise.name)));
  const exercises = suggestions.programExercises
    .filter((exercise) => !isSamePrescription(exercise, values))
    .map((exercise): Suggestion => ({ kind: 'exercise', exercise }));
  const names = suggestions.libraryNames
    .filter((name) => normalizeName(name) !== typedName && !programNames.has(normalizeName(name)))
    .map((name): Suggestion => ({ kind: 'name', name }));
  return [...exercises, ...names].slice(0, maxSuggestions);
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
    const placement = isEdit && isId(exerciseId) ? await getDayExercise(database, trainingDayId, exerciseId) : null;
    return { day, placement };
  }, [trainingDayId, exerciseId, isEdit]);
  const { data } = useFocusedData(load);
  const [edits, setEdits] = useState<Partial<Record<Field, string>>>({});
  const [suggestionsShown, setSuggestionsShown] = useState(!isEdit);
  const [suggestions, setSuggestions] = useState<ExerciseSuggestions | null>(null);
  const [error, setError] = useState<{ field?: Field; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const nameRef = useRef<TextInputInstance>(null);
  const setsRef = useRef<TextInputInstance>(null);
  const repsRef = useRef<TextInputInstance>(null);
  const notesRef = useRef<TextInputInstance>(null);

  const placement = data?.placement;
  const programId = data?.day.programId;
  const name = edits.name ?? placement?.name ?? '';
  const sets = edits.sets ?? (placement ? String(placement.sets) : '');
  const reps = edits.reps ?? placement?.reps ?? '';
  const notes = edits.notes ?? placement?.notes ?? '';
  const identityChanged = !!placement && !isSamePrescription(placement, { name, sets, reps });
  const shownSuggestions = suggestionsShown && suggestions ? pickSuggestions(suggestions, { name, sets, reps }) : [];
  const missing = data === null
    ? 'Training day not found.'
    : isEdit && data?.placement === null ? 'Exercise not found on this day.' : null;

  useEffect(() => {
    if (!suggestionsShown || programId === undefined) return;
    let current = true;
    getExerciseSuggestions(db, programId, name).then(
      (result) => {
        if (current) setSuggestions(result);
      },
      () => {
        if (current) setSuggestions(null);
      },
    );
    return () => {
      current = false;
    };
  }, [db, programId, name, suggestionsShown]);

  function change(field: Field, text: string) {
    setEdits((current) => ({ ...current, [field]: text }));
    setError(null);
    if (field === 'name') setSuggestionsShown(true);
  }

  function pickSuggestion(suggestion: Suggestion) {
    if (suggestion.kind === 'exercise') {
      const { exercise } = suggestion;
      setEdits((current) => ({ ...current, name: exercise.name, sets: String(exercise.sets), reps: exercise.reps }));
    } else {
      const pickedName = suggestion.name;
      setEdits((current) => ({ ...current, name: pickedName }));
      setsRef.current?.focus();
    }
    setSuggestionsShown(false);
    setError(null);
  }

  function focusField(field: Field) {
    const refs = { name: nameRef, sets: setsRef, reps: repsRef, notes: notesRef };
    refs[field].current?.focus();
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
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: '/day/[dayId]', params: { dayId: String(trainingDayId) } });
      }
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
              autoFocus={!isEdit}
              autoCorrect={false}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setsRef.current?.focus()}
            />
            {shownSuggestions.length ? (
              <View>
                {shownSuggestions.map((suggestion) => (
                  <SuggestionRow
                    key={suggestion.kind === 'exercise' ? `exercise-${suggestion.exercise.id}` : `name-${suggestion.name}`}
                    suggestion={suggestion}
                    onPress={() => pickSuggestion(suggestion)}
                  />
                ))}
              </View>
            ) : null}
          </View>
          <TextField
            ref={setsRef}
            label="Suggested sets"
            placeholder="e.g. 3"
            keyboardType="number-pad"
            value={sets}
            onChangeText={(text) => change('sets', text)}
            error={error?.field === 'sets' ? error.message : null}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => repsRef.current?.focus()}
          />
          <View className="gap-2">
            <TextField
              ref={repsRef}
              label="Suggested reps"
              placeholder="e.g. 10 or 8-12"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              autoCorrect={false}
              value={reps}
              onChangeText={(text) => change('reps', text)}
              error={error?.field === 'reps' ? error.message : null}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => notesRef.current?.focus()}
            />
            {identityChanged ? (
              <Text accessibilityLiveRegion="polite" className="text-meta text-muted">
                This prescription has separate history.
              </Text>
            ) : null}
          </View>
          <TextField
            ref={notesRef}
            label="Program note (optional)"
            placeholder="e.g. @90%"
            value={notes}
            onChangeText={(text) => change('notes', text)}
            returnKeyType="done"
            onSubmitEditing={saveExercise}
          />
          {error && !error.field ? (
            <Text accessibilityRole="alert" className="text-meta text-danger">{error.message}</Text>
          ) : null}
          <Button label={isEdit ? 'Save changes' : 'Add exercise'} disabled={saving} onPress={saveExercise} />
        </>
      ) : null}
    </NameForm>
  );
}

function SuggestionRow({ suggestion, onPress }: { suggestion: Suggestion; onPress: () => void }) {
  const exercise = suggestion.kind === 'exercise' ? suggestion.exercise : null;
  const name = suggestion.kind === 'exercise' ? suggestion.exercise.name : suggestion.name;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={exercise ? `${name}, ${describePrescription(exercise)}` : name}
      accessibilityHint={exercise ? 'Fills in the name, sets and reps' : 'Fills in the name'}
      onPress={onPress}
      className="min-h-12 justify-center border-b border-rule py-3 active:bg-tint">
      <Text className="text-body text-text">
        {name}
        {exercise ? <Text className="text-muted">{` · ${formatPrescription(exercise)}`}</Text> : null}
      </Text>
    </Pressable>
  );
}
