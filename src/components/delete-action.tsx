import { Alert } from 'react-native';

import { IconButton } from '@/components/icon';

type Confirmation = {
  /** The alert's title, which names the item. */
  title: string;
  consequence: string;
  /** The destructive alert button, such as "Delete day". */
  action: string;
  onConfirm: () => void;
};

/** Asks with a native alert before deleting or removing something. */
export function confirmDelete({ title, consequence, action, onConfirm }: Confirmation) {
  Alert.alert(title, consequence, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

/** A header trash icon, labelled with the item, that deletes after a native confirmation. */
export function DeleteIconButton({ label, disabled, ...confirmation }: Confirmation & { label: string; disabled: boolean }) {
  return (
    <IconButton name="trash" label={label} variant="danger" disabled={disabled} onPress={() => confirmDelete(confirmation)} />
  );
}
