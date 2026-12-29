import { useRouter } from 'expo-router';
import { type SQLiteDatabase } from 'expo-sqlite';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CalculatorButton } from '@/components/calculator';
import { DayActions, DayFooter } from '@/components/day-footer';
import { EmptyState } from '@/components/empty-state';
import { RowText } from '@/components/log-list';
import { MoreMenu } from '@/components/more-menu';
import { useSheet } from '@/components/sheet';
import { ThemeSheet } from '@/components/theme-sheet';
import { listDayExercises } from '@/db/exercises';
import { listPrograms } from '@/db/programs';
import { getSessionInProgress, getSuggestedNextDay } from '@/db/workout-sessions';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatPrescription } from '@/prescription';

async function loadHome(db: SQLiteDatabase) {
  const [programs, running] = await Promise.all([listPrograms(db), getSessionInProgress(db)]);
  const activeProgram = programs.find((program) => program.isActive);
  const next = activeProgram ? await getSuggestedNextDay(db, activeProgram.id) : null;
  // A workout in progress takes the next day's place, even when it belongs to another program.
  const day = running?.trainingDayId != null ? { id: running.trainingDayId, name: running.dayName } : next;
  const exercises = day ? await listDayExercises(db, day.id) : [];
  const program = programs.find(({ id }) => id === running?.programId) ?? activeProgram;
  return { hasPrograms: programs.length > 0, program, day, exercises, running };
}

export default function HomeScreen() {
  const router = useRouter();
  const { data, reload } = useFocusedData(loadHome);
  const { busy, update } = useDetailUpdate(reload);
  const themeSheet = useSheet();
  const program = data?.program;
  const day = data?.day;

  const menu = [
    { label: 'Programs', onPress: () => router.push('/programs') },
    { label: 'Theme', onPress: themeSheet.show },
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="w-full max-w-[640px] flex-row justify-end self-center px-2 pt-2">
        <CalculatorButton />
        {data && day ? (
          <DayActions dayId={day.id} name={day.name} running={data.running} disabled={busy} update={update} actions={menu} />
        ) : <MoreMenu title="Training log" actions={menu} />}
        <ThemeSheet {...themeSheet} />
      </View>
      <ScrollView contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-8 pt-6">
        {data && !program ? (
          <EmptyState
            title={data.hasPrograms ? 'Choose a program to train.' : 'Build your first program.'}
            detail={data.hasPrograms ? 'Set a program as active to see your next workout.' : 'Group your training days in one place.'}
            actionLabel={data.hasPrograms ? 'Choose program' : 'Create program'}
            onAction={() => router.push(data.hasPrograms ? '/programs' : '/edit-program')}
          />
        ) : null}
        {program ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Program, ${program.name}`} accessibilityHint="Opens program details"
            onPress={() => router.push({ pathname: '/program/[programId]', params: { programId: String(program.id) } })}
            className="min-h-12 justify-center self-start rounded-control active:opacity-60">
            <Text className="text-display font-semibold text-text">{program.name}</Text>
          </Pressable>
        ) : null}
        {program && !day ? (
          <EmptyState detail="Add your first training day." actionLabel="Add day" onAction={() => router.push({
            pathname: '/edit-day', params: { programId: String(program.id) },
          })} />
        ) : null}
        {data && day ? (
          <>
            <View className="mb-3 mt-5 flex-row flex-wrap items-baseline justify-between gap-x-4">
              <Text accessibilityRole="header" className="shrink text-row font-semibold text-text">{day.name}</Text>
              {data.running ? <Text className="text-meta text-muted">In progress</Text> : null}
            </View>
            {data.exercises.map((item) => (
              <View key={item.id} accessible
                accessibilityLabel={[item.name, describePrescription(item), item.notes].filter(Boolean).join(', ')}>
                <RowText name={item.name} detail={[formatPrescription(item), item.notes].filter(Boolean).join(' · ')} />
              </View>
            ))}
            {data.exercises.length ? null : (
              <View className="items-start gap-3">
                <Text className="text-body text-muted">No exercises yet.</Text>
                <Button label="Add exercises" onPress={() => router.push({
                  pathname: '/day/[dayId]', params: { dayId: String(day.id) },
                })} />
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
      {data && day ? (
        <DayFooter dayId={day.id} name={day.name} hasExercises={data.exercises.length > 0} running={data.running}
          disabled={busy} />
      ) : null}
    </SafeAreaView>
  );
}
