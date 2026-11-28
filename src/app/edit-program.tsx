import { useLocalSearchParams, useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { useCallback } from 'react';
import { Text } from 'react-native';

import { NameFields } from '@/components/name-fields';
import { NameForm } from '@/components/name-form';
import { createProgram, getProgram, renameProgram } from '@/db/programs';
import { useFocusedData } from '@/hooks/use-focused-data';

export default function EditProgramScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const params = useLocalSearchParams<{ programId?: string }>();
  const isRename = params.programId !== undefined;
  const programId = Number(params.programId);
  const load = useCallback(async (database: SQLiteDatabase) => {
    if (!Number.isSafeInteger(programId) || programId < 1) return null;
    return getProgram(database, programId);
  }, [programId]);
  const { data: program } = useFocusedData(load);

  async function save(name: string) {
    if (isRename) await renameProgram(db, programId, name);
    else await createProgram(db, name);
    if (router.canGoBack()) router.back();
    else router.replace('/programs');
  }

  return (
    <NameForm title={isRename ? 'Rename program' : 'New program'}>
      {!isRename || program ? (
        <NameFields kind="program" initialName={program?.name} onSave={save} />
      ) : program === null ? <Text className="text-body text-text">Program not found.</Text> : null}
    </NameForm>
  );
}
