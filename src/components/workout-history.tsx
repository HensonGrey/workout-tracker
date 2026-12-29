import { type ReactNode, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { WorkoutSessionStatus } from '@/db/entities';
import type { ExerciseHistoryEntry } from '@/db/workout-sessions';
import { formatDate } from '@/format-date';

/** The full-width grey panel that sets history apart and fills the rest of the page. */
export function HistoryPanel({ children }: { children: ReactNode }) {
  return (
    <View className="mt-8 grow border-t border-rule bg-surface px-5 pb-8 pt-5">
      <Text accessibilityRole="header" className="text-meta text-muted">History</Text>
      {children}
    </View>
  );
}

/** A past workout's date, with the body weight at the right. */
export function HistoryHeading({ startedAt, bodyWeight }: Pick<ExerciseHistoryEntry, 'startedAt' | 'bodyWeight'>) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text className="shrink text-body font-bold text-text">{formatDate(startedAt)}</Text>
      {bodyWeight !== null ? (
        <View accessible accessibilityLabel={`Body weight ${bodyWeight} kilograms`} className="flex-row items-center gap-1">
          <Icon name="bodyWeight" size={18} />
          <Text className="text-body font-bold tabular-nums text-text">{bodyWeight}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** An exercise's past workouts. */
export function WorkoutHistory({ history }: { history: ExerciseHistoryEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <HistoryPanel>
      {history.length === 0 ? <Text className="mt-2 text-body text-muted">Your first session with this exercise.</Text> : null}
      {(expanded ? history : history.slice(0, 3)).map((entry, index) => {
        const skipped = entry.status === WorkoutSessionStatus.Skipped ? 'Day skipped' : entry.skipped ? 'Skipped' : '';
        return (
          <View key={entry.sessionId} className={`gap-1 py-4 ${index ? 'border-t border-rule' : ''}`}>
            <HistoryHeading startedAt={entry.startedAt} bodyWeight={entry.bodyWeight} />
            {skipped ? <Text className="text-body text-muted">{skipped}</Text> : null}
            {entry.savedSets.map((set) => (
              <Text key={set.id} accessibilityLabel={`Set ${set.setNumber}, ${set.weight} kilograms, ${set.reps} reps`}
                className="text-body tabular-nums text-text">
                {set.weight} × {set.reps}
              </Text>
            ))}
            {entry.sessionNote ? (
              <Text accessibilityLabel={`Note, ${entry.sessionNote}`} className="text-body font-bold text-text">{entry.sessionNote}</Text>
            ) : null}
          </View>
        );
      })}
      {!expanded && history.length > 3 ? (
        <View className="-ml-4 self-start">
          <Button label="Show older" variant="text" onPress={() => setExpanded(true)} />
        </View>
      ) : null}
    </HistoryPanel>
  );
}
