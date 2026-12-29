import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { NameForm } from '@/components/name-form';
import { TextField } from '@/components/text-field';
import { HistoryHeading, HistoryPanel } from '@/components/workout-history';
import { WorkoutSessionStatus } from '@/db/entities';
import { getPassedDays, getRecentBodyWeights, skipTrainingDay, startWorkoutSession } from '@/db/workout-sessions';
import { useFocusedData } from '@/hooks/use-focused-data';
import { parseKg } from '@/workout-values';

// Fits five characters, such as 102.5, at the default text size, and grows with the text.
const weightWidth = 88;

/** Asks for today's body weight, then starts the day in `dayId` or, with `mode=skip`, records it as skipped. */
export default function StartSessionScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { dayId, dayName, mode } = useLocalSearchParams<{ dayId: string; dayName?: string; mode?: 'skip' }>();
  const skip = mode === 'skip';
  const action = skip ? 'Skip day' : 'Start workout';
  const [weight, setWeight] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const allowExit = usePreventRemove(saving, () => {});
  const { fontScale } = useWindowDimensions();
  const load = useCallback(async (database: SQLiteDatabase) => {
    const [past, passed] = await Promise.all([getRecentBodyWeights(database, Number(dayId)), getPassedDays(database, Number(dayId))]);
    return { past, passed };
  }, [dayId]);
  const { past = [], passed = [] } = useFocusedData(load).data ?? {};

  async function submit() {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    try {
      const bodyWeight = parseKg(weight);
      let sessionId: number | undefined;
      if (skip) await skipTrainingDay(db, Number(dayId), bodyWeight);
      else sessionId = await startWorkoutSession(db, Number(dayId), bodyWeight);
      Keyboard.dismiss();
      setSaving(false);
      allowExit();
      // A hand-built navigation.reset breaks Expo Router's state ("Linking did not produce an initial navigation state").
      if (sessionId === undefined) router.dismissTo('/');
      else router.replace({ pathname: '/session/[sessionId]', params: { sessionId: String(sessionId) } });
    } catch (cause) {
      pending.current = false;
      setSaving(false);
      const message = (cause as Error).message;
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    }
  }

  return (
    <NameForm title={action} footer={<Button label={action} disabled={saving} onPress={submit} />}>
      <View className="-mt-5">
        {dayName ? <Text className="text-body text-muted">{dayName}</Text> : null}
        {passed.length ? <Text className="text-body text-text">Also skips {passed.map((day) => day.name).join(', ')}.</Text> : null}
      </View>
      <TextField
        label="Today's body weight"
        accessibilityLabel="Today's body weight in kilograms"
        unit="kg"
        style={{ width: weightWidth * Math.max(fontScale, 1) }}
        placeholder="82.5"
        value={weight}
        onChangeText={(value) => { setWeight(value); setError(''); }}
        error={error}
        autoFocus
        editable={!saving}
        keyboardType="decimal-pad"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      {past.length ? (
        <View className="-mx-5 -mb-8 grow">
          <HistoryPanel>
            {past.map((entry, index) => (
              <View key={entry.sessionId} className={`py-3 ${index ? 'border-t border-rule' : ''}`}>
                <HistoryHeading {...entry} />
                {entry.status === WorkoutSessionStatus.Skipped ? <Text className="text-body text-muted">Day skipped</Text> : null}
              </View>
            ))}
          </HistoryPanel>
        </View>
      ) : null}
    </NameForm>
  );
}
