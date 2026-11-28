import { usePreventRemove } from 'expo-router/react-navigation';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Alert, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';

type NameFieldsProps = {
  kind: 'program' | 'day';
  initialName?: string;
  onSave: (name: string) => Promise<void>;
  onCancel?: () => void;
};

export function NameFields({ kind, initialName, onSave, onCancel }: NameFieldsProps) {
  const [name, setName] = useState(initialName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // Leaving the screen during an inline rename asks before a changed name is thrown away.
  usePreventRemove(!!onCancel && !saving && name.trim() !== initialName, ({ repeat }) => {
    Alert.alert('Discard the new name?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          onCancel?.();
          repeat();
        },
      },
    ]);
  });

  async function submit() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await onSave(name);
    } catch (cause) {
      // A successful save closes the editor, so only a failed save should unlock it.
      savingRef.current = false;
      setSaving(false);
      const message = (cause as Error).message;
      setError(message);
      AccessibilityInfo.announceForAccessibility(message);
    }
  }

  return (
    <View className="gap-4">
      <TextField
        label={kind === 'program' ? 'Program name' : 'Day name'}
        placeholder={kind === 'program' ? 'e.g. Strength' : 'e.g. Lower body'}
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        error={error}
        autoFocus
        selectTextOnFocus={initialName !== undefined}
        editable={!saving}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View className={onCancel ? 'flex-row flex-wrap gap-2' : ''}>
        <Button label={initialName === undefined ? `Create ${kind}` : 'Save changes'} disabled={saving} onPress={submit} />
        {onCancel ? <Button label="Cancel" variant="secondary" disabled={saving} onPress={onCancel} /> : null}
      </View>
    </View>
  );
}
