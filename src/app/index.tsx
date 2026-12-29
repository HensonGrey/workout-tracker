import { useRouter } from 'expo-router';
import { type SQLiteDatabase } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CalculatorButton } from '@/components/calculator';
import { DayActions, DayFooter } from '@/components/day-footer';
import { EmptyState } from '@/components/empty-state';
import { NumberedRow } from '@/components/log-list';
import { MoreMenu } from '@/components/more-menu';
import { useSheet } from '@/components/sheet';
import { ThemeSheet } from '@/components/theme-sheet';
import { type DayExercise, listDayExercises } from '@/db/exercises';
import { listPrograms } from '@/db/programs';
import { listTrainingDays } from '@/db/training-days';
import { getSessionInProgress, getSuggestedNextDay, rotateTo } from '@/db/workout-sessions';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { useFocusedData } from '@/hooks/use-focused-data';
import { describePrescription, formatPrescription } from '@/prescription';

async function loadHome(db: SQLiteDatabase) {
  const [programs, running] = await Promise.all([listPrograms(db), getSessionInProgress(db)]);
  const activeProgram = programs.find((program) => program.isActive);
  const program = programs.find(({ id }) => id === running?.programId) ?? activeProgram;
  const next = activeProgram ? await getSuggestedNextDay(db, activeProgram.id) : null;
  // A workout in progress takes the place of all days, even when it belongs to another program.
  const shown = running?.trainingDayId != null ? [{ id: running.trainingDayId, name: running.dayName }]
    : activeProgram && next ? rotateTo(await listTrainingDays(db, activeProgram.id), next.id) : [];
  const days = await Promise.all(shown.map(async ({ id, name }) => ({ id, name, exercises: await listDayExercises(db, id) })));
  return { hasPrograms: programs.length > 0, program, days, running };
}

export default function HomeScreen() {
  const router = useRouter();
  const { data, reload } = useFocusedData(loadHome);
  const { busy, update } = useDetailUpdate(reload);
  const themeSheet = useSheet();
  const program = data?.program;
  const days = data?.days ?? [];
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  // A new order of days, such as after a workout, starts again at Up next.
  const order = `${data?.running?.id ?? ''}:${days.map(({ id }) => id).join()}`;
  const [page, setPage] = useState({ order, index: 0 });
  const index = page.order === order ? page.index : 0;
  const day = days.at(index);

  function goTo(target: number) {
    if (target >= 0 && target < days.length) pager.current?.scrollTo({ x: target * width });
  }

  const menu = [
    { label: 'Programs', onPress: () => router.push('/programs') },
    { label: 'Theme', onPress: themeSheet.show },
    { label: 'Backup', onPress: () => router.push('/backup') },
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
      <View className="w-full max-w-[640px] self-center px-5 pt-6">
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
      </View>
      {data && day ? (
        <ScrollView key={order} ref={pager} horizontal pagingEnabled className="flex-1" showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => {
            const target = Math.round(nativeEvent.contentOffset.x / width);
            setPage({ order, index: Math.min(Math.max(target, 0), days.length - 1) });
          }}>
          {days.map((item, i) => (
            <View key={item.id} style={{ width }} aria-hidden={i !== index}>
              <DayPage day={item} mark={data.running ? 'In progress' : i === 0 ? 'Up next' : undefined} />
            </View>
          ))}
        </ScrollView>
      ) : null}
      {day && days.length > 1 ? (
        <View accessible accessibilityRole="adjustable" accessibilityLabel="Day" accessibilityValue={{ text: `${day.name}, ${index + 1} of ${days.length}` }}
          accessibilityActions={[{ name: 'increment', label: 'Next day' }, { name: 'decrement', label: 'Previous day' }]}
          onAccessibilityAction={({ nativeEvent }) => goTo(index + (nativeEvent.actionName === 'increment' ? 1 : -1))}
          className="flex-row justify-center gap-2 py-2">
          {days.map(({ id }, i) => <View key={id} className={`h-2 w-2 rounded-full ${i === index ? 'bg-text' : 'bg-rule'}`} />)}
        </View>
      ) : null}
      {data && day ? (
        <DayFooter dayId={day.id} name={day.name} hasExercises={day.exercises.length > 0} running={data.running}
          disabled={busy} />
      ) : null}
    </SafeAreaView>
  );
}

type DayPageProps = { day: { id: number; name: string; exercises: DayExercise[] }; mark?: string };

function DayPage({ day, mark }: DayPageProps) {
  const router = useRouter();
  return (
    <ScrollView contentContainerClassName="w-full max-w-[640px] self-center px-5 pb-8">
      <View className="mb-1 mt-5 flex-row flex-wrap items-baseline justify-between gap-x-4">
        <Text accessibilityRole="header" className="shrink text-row font-semibold text-text">{day.name}</Text>
        {mark ? <Text className="text-meta font-semibold text-accent">{mark}</Text> : null}
      </View>
      {day.exercises.map((item, index) => (
        <View key={item.id} accessible className={index ? 'border-t border-rule' : ''}
          accessibilityLabel={[item.name, describePrescription(item), item.notes].filter(Boolean).join(', ')}>
          <NumberedRow number={index + 1} name={item.name} detail={[formatPrescription(item), item.notes].filter(Boolean).join(' · ')} />
        </View>
      ))}
      {day.exercises.length ? null : (
        <View className="items-start gap-3 pt-2">
          <Text className="text-body text-muted">No exercises yet.</Text>
          <Button label="Add exercises" onPress={() => router.push({
            pathname: '/day/[dayId]', params: { dayId: String(day.id) },
          })} />
        </View>
      )}
    </ScrollView>
  );
}
