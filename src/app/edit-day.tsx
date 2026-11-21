import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { createTrainingDay, getTrainingDay, renameTrainingDay } from '@/db/training-days';
import { useFocusedData } from '@/hooks/use-focused-data';

export default function EditDayScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ programId?: string; trainingDayId?: string }>();
  const isRename = params.trainingDayId !== undefined;
  const trainingDayId = Number(params.trainingDayId);
  const programId = Number(params.programId);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!Number.isSafeInteger(trainingDayId) || trainingDayId < 1) return null;
    return getTrainingDay(database, trainingDayId);
  }, [trainingDayId]);
  const { data: day } = useFocusedData(load);
  const [name, setName] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const dayName = name ?? day?.name ?? '';
  const parentId = isRename ? day?.programId : programId;
  const canSave = parentId !== undefined && Number.isSafeInteger(parentId) && parentId > 0;

  async function saveDay() {
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (isRename) {
        await renameTrainingDay(db, trainingDayId, dayName);
      } else {
        await createTrainingDay(db, parentId, dayName);
      }
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: '/program/[programId]', params: { programId: String(parentId) } });
      }
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: isRename ? 'Rename day' : 'New day' }} />
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-6 px-4 py-6"
        keyboardShouldPersistTaps="handled">
        {canSave ? (
          <>
            <TextField
              label="Name"
              value={dayName}
              onChangeText={(text) => {
                setName(text);
                setError(null);
              }}
              error={error}
              autoFocus={!isRename}
              editable={!saving}
              returnKeyType="done"
              onSubmitEditing={saveDay}
            />
            <Button label={isRename ? 'Save' : 'Create day'} disabled={saving} onPress={saveDay} />
          </>
        ) : isRename && day === undefined ? null : (
          <Text className="text-[17px] text-text">{isRename ? 'Training day not found.' : 'Program not found.'}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
