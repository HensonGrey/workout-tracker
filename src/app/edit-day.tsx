import { useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { Text } from 'react-native';

import { NameFields } from '@/components/name-fields';
import { NameForm } from '@/components/name-form';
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
  const parentId = isRename ? day?.programId : programId;
  const canSave = parentId !== undefined && Number.isSafeInteger(parentId) && parentId > 0;

  async function saveDay(name: string) {
    if (isRename) await renameTrainingDay(db, trainingDayId, name);
    else await createTrainingDay(db, programId, name);
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/program/[programId]', params: { programId: String(parentId) } });
  }

  return (
    <NameForm title={isRename ? 'Rename day' : 'New day'}>
      {canSave ? (
        <NameFields kind="day" initialName={day?.name} onSave={saveDay} />
      ) : isRename && day === undefined ? null : (
        <Text className="text-body text-text">{isRename ? 'Training day not found.' : 'Program not found.'}</Text>
      )}
    </NameForm>
  );
}
