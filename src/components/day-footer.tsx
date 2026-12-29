import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { confirmDelete } from '@/components/delete-action';
import { showDialog } from '@/components/dialog';
import { MoreMenu, type MoreMenuAction } from '@/components/more-menu';
import type { WorkoutSession } from '@/db/entities';
import { deleteTrainingDay } from '@/db/training-days';
import { skipWorkoutSession } from '@/db/workout-sessions';
import type { useDetailUpdate } from '@/hooks/use-detail-update';

type DayProps = {
  dayId: number;
  name: string;
  /** The workout in progress, on this day or another. */
  running: WorkoutSession | null;
  disabled: boolean;
};

type DayActionsProps = DayProps & {
  /** The screen's `useDetailUpdate` writer, so the menu shares its busy state and reload. */
  update: ReturnType<typeof useDetailUpdate>['update'];
  /** Runs once the day is deleted; without it the screen reloads. */
  afterDelete?: () => void;
  /** The screen's own actions, shown above the day's. */
  actions?: MoreMenuAction[];
};

/** The three-dot menu at the top right, to skip or delete the day. */
export function DayActions({ dayId, name, running, disabled, update, afterDelete, actions = [] }: DayActionsProps) {
  const db = useSQLiteContext();
  const router = useRouter();
  const session = running?.trainingDayId === dayId ? running : null;

  function skipDay() {
    if (!session) {
      router.push({ pathname: '/start-session', params: { dayId: String(dayId), dayName: name, mode: 'skip' } });
      return;
    }
    // The running workout already has today's body weight, so skipping it only asks to confirm.
    showDialog({
      title: `Skip ${name}?`,
      message: 'Your saved work stays in history. The next day moves up.',
      action: 'Skip day',
      onConfirm: () => update('Could not skip the day', () => skipWorkoutSession(db, session.id)),
    });
  }

  return (
    <MoreMenu title={name} disabled={disabled} actions={[
      ...actions,
      { label: 'Skip day', disabled: !!running && !session, onPress: skipDay },
      { label: 'Delete day', destructive: true, disabled: !!session, onPress: () => confirmDelete({
        title: `Delete ${name}?`,
        consequence: 'This removes the day from the program. Its past workouts stay in history.',
        action: 'Delete day',
        onConfirm: () => update('Could not delete the day', () => deleteTrainingDay(db, dayId), afterDelete),
      }) },
    ]} />
  );
}

/** The full-width Start or Resume at the bottom of Home and the day screen. */
export function DayFooter({ dayId, name, hasExercises, running, disabled }: DayProps & { hasExercises: boolean }) {
  const router = useRouter();
  const session = running?.trainingDayId === dayId ? running : null;
  if (!session && (!hasExercises || running)) return null;
  return (
    <View className="w-full max-w-[640px] self-center bg-background px-5 py-3">
      {session ? (
        <Button label="Resume" accessibilityLabel={`Resume ${name}`} disabled={disabled} onPress={() => router.push({
          pathname: '/session/[sessionId]', params: { sessionId: String(session.id) },
        })} />
      ) : (
        <Button label="Start" accessibilityLabel={`Start ${name}`} disabled={disabled} onPress={() => router.push({
          pathname: '/start-session', params: { dayId: String(dayId), dayName: name },
        })} />
      )}
    </View>
  );
}
