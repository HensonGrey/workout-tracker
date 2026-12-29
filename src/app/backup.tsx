import { Directory, File, Paths } from 'expo-file-system';
import { Stack, useRouter } from 'expo-router';
import { shareAsync } from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { showDialog } from '@/components/dialog';
import { type Backup, countBackup, parseBackup, readBackup, restoreBackup } from '@/db/backup';
import { useDetailUpdate } from '@/hooks/use-detail-update';
import { formatCount } from '@/prescription';

function describe(backup: Backup): string {
  const { programs, workouts } = countBackup(backup);
  return `${formatCount(programs, 'program')} and ${formatCount(workouts, 'workout')}`;
}

/** Saves to the phone's Downloads folder; false when there is none, as on iPhones, or the phone refuses. */
async function saveToDownloads(name: string, text: string): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    // Android 11 and later let an app add files of its own here without a permission.
    await new Directory('file:///storage/emulated/0/Download').createFile(name, 'application/json').write(text);
    return true;
  } catch {
    return false;
  }
}

export default function BackupScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  // This screen shows no stored data, so there is nothing to reload.
  const { busy, update } = useDetailUpdate(async () => {});

  function exportData() {
    void update('Could not export', async () => {
      // Local date and time, so every export is a new file.
      const now = new Date();
      const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace(/[T:]/g, '-');
      const name = `workout-backup-${stamp}.json`;
      const text = JSON.stringify(await readBackup(db));
      if (await saveToDownloads(name, text)) {
        showDialog({ title: 'Saved to Downloads', message: name });
        return;
      }
      const file = new File(Paths.cache, name);
      await file.write(text);
      await shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
    });
  }

  function importData() {
    void update('Could not import', async () => {
      // No type filter: some file apps don't know that a downloaded backup is JSON, and would grey it out.
      const picked = await File.pickFileAsync();
      if (picked.canceled) return;
      const backup = parseBackup(await picked.result.text());
      const current = await readBackup(db);
      showDialog({
        title: 'Replace all data?',
        message: `The backup has ${describe(backup)}. It replaces the ${describe(current)} in the app now, which can’t be undone.`,
        action: 'Replace data',
        destructive: true,
        onConfirm: () => update('Could not import', () => restoreBackup(db, backup), () => {
          router.dismissTo('/');
          showDialog({ title: 'Backup restored', message: `You now have ${describe(backup)}.` });
        }),
      });
    });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 bg-background">
      <Stack.Screen options={{ title: 'Backup' }} />
      <ScrollView contentContainerClassName="w-full max-w-[640px] self-center gap-8 px-5 pb-6 pt-2">
        <View className="gap-2">
          <Text accessibilityRole="header" className="text-display font-semibold text-text">Backup</Text>
          <Text className="text-body text-muted">
            Your programs and workouts are only on this phone. Export saves them all to one file.
          </Text>
        </View>
        <Button label="Export data" disabled={busy} onPress={exportData} />
        <View className="gap-3">
          <Text className="text-body text-muted">Importing a backup replaces everything in the app.</Text>
          <Button label="Import data" variant="secondary" disabled={busy} onPress={importData} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
