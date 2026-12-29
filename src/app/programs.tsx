import { Stack, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeleteIconButton } from '@/components/delete-action';
import { ActiveLabel, AddButton } from '@/components/log-list';
import { deleteProgram, listPrograms } from '@/db/programs';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';

export default function ProgramsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { data: programs, reload } = useFocusedData(listPrograms);
  const { busy, update } = useDetailUpdate(reload);

  function openProgram(programId: number) {
    router.push({ pathname: '/program/[programId]', params: { programId: String(programId) } });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Programs' }} />
      <ScrollView contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-6">
        <Text accessibilityRole="header" className="pb-6 pt-2 text-display font-semibold text-text">Programs</Text>
        {programs?.length ? (
          <View>
            {programs.map((program) => (
              <View key={program.id} className="flex-row items-center">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={program.isActive ? `${program.name}, active` : program.name}
                  accessibilityHint="Opens the program and its training days"
                  onPress={() => openProgram(program.id)}
                  className="min-h-16 flex-1 justify-center py-3 active:bg-tint">
                  <Text className="text-row font-semibold text-text">{program.name}</Text>
                  {program.isActive ? <ActiveLabel /> : null}
                </Pressable>
                <DeleteIconButton
                  label={`Delete ${program.name}`}
                  title={`Delete ${program.name}?`}
                  consequence="This deletes its training days, exercises and workout history."
                  action="Delete program"
                  disabled={busy}
                  onConfirm={() => update('Could not delete the program', () => deleteProgram(db, program.id))}
                />
              </View>
            ))}
          </View>
        ) : null}
        {programs ? (
          <AddButton
            label="Create program"
            emptyText={programs.length ? undefined : 'No programs yet.'}
            onPress={() => router.push('/edit-program')}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
