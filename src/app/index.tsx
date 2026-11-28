import { useRouter } from 'expo-router';
import { type SQLiteDatabase, useSQLiteContext } from 'expo-sqlite';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { DeleteIconButton } from '@/components/delete-action';
import { RowText } from '@/components/log-list';
import { ProgramCover } from '@/components/program-cover';
import { getActiveProgram, listPrograms } from '@/db/programs';
import { deleteTrainingDay, listTrainingDays } from '@/db/training-days';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';

async function loadHome(db: SQLiteDatabase) {
  const [programs, activeProgram] = await Promise.all([listPrograms(db), getActiveProgram(db)]);
  const days = activeProgram ? await listTrainingDays(db, activeProgram.id) : [];
  return { hasPrograms: programs.length > 0, activeProgram, days };
}

export default function HomeScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { data, reload } = useFocusedData(loadHome);
  const { busy, update } = useDetailUpdate(reload);
  const activeProgram = data?.activeProgram;
  const days = data?.days ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <FlatList
        data={days}
        keyExtractor={(day) => String(day.id)}
        contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-8"
        ListHeaderComponent={
          <>
            <View className="flex-row flex-wrap items-center justify-between gap-2 pb-5 pt-3">
              <View className="max-w-full flex-row items-center gap-2">
                <View aria-hidden className="h-8 flex-row items-center gap-[2px]">
                  <View className="h-4 w-[4px] rounded-full bg-accent" />
                  <View className="h-[25px] w-[5px] rounded-full bg-accent" />
                  <View className="h-5 w-[4px] rounded-full bg-accent" />
                </View>
                <Text accessibilityRole="header" className="shrink text-row font-bold tracking-tight text-text">
                  Training log
                </Text>
              </View>
              <Button label="Programs" icon="book" variant="secondary" onPress={() => router.push('/programs')} />
            </View>
            {data && !activeProgram ? (
              <ProgramCover
                title={data.hasPrograms ? 'Choose a program to train.' : 'Build your first program.'}
                detail={data.hasPrograms ? 'Set a program as active to see its training days here.' : 'Group your training days in one place.'}
                action={data.hasPrograms
                  ? { label: 'Choose program', icon: 'arrow', onPress: () => router.push('/programs') }
                  : { label: 'Create program', icon: 'add', onPress: () => router.push('/edit-program') }}
              />
            ) : null}
            {activeProgram ? (
              <ProgramCover
                active
                title={activeProgram.name}
                detail={days.length
                  ? `${days.length} training ${days.length === 1 ? 'day' : 'days'}`
                  : 'Add your first training day.'}
                onOpen={() => router.push({
                  pathname: '/program/[programId]',
                  params: { programId: String(activeProgram.id) },
                })}
              />
            ) : null}
            {days.length ? (
              <View className="mt-8 border-b border-rule pb-3">
                <Text accessibilityRole="header" className="text-row font-semibold text-text">Training days</Text>
              </View>
            ) : null}
          </>
        }
        renderItem={({ item, index }) => (
          <View className="flex-row items-center border-b border-rule">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name}
              accessibilityHint="Opens the day and its exercises"
              className="flex-1 active:bg-tint"
              onPress={() => router.push({ pathname: '/day/[dayId]', params: { dayId: String(item.id) } })}>
              <RowText name={item.name} index={index} />
            </Pressable>
            <DeleteIconButton
              label={`Delete ${item.name}`}
              title={`Delete ${item.name}?`}
              consequence="This removes the day from the program. Its past workouts stay in history."
              action="Delete day"
              disabled={busy}
              onConfirm={() => update('Could not delete the day', () => deleteTrainingDay(db, item.id))}
            />
          </View>
        )}
      />
    </SafeAreaView>
  );
}
