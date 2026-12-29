import { showDialog } from '@/components/dialog';
import { IconButton } from '@/components/icon';

type Confirmation = {
  /** The dialog's title, which names the item. */
  title: string;
  consequence: string;
  /** The destructive button, such as "Delete day". */
  action: string;
  onConfirm: () => void;
};

/** Asks before deleting or removing something. */
export function confirmDelete({ title, consequence, action, onConfirm }: Confirmation) {
  showDialog({ title, message: consequence, action, destructive: true, onConfirm });
}

/** The words of the question before a day is deleted. */
export function dayDeletion(name: string) {
  return {
    title: `Delete ${name}?`,
    consequence: 'This removes the day from the program. Its past workouts stay in history.',
    action: 'Delete day',
  };
}

/** A header trash icon, labelled with the item, that deletes after a confirmation. */
export function DeleteIconButton({ label, disabled, ...confirmation }: Confirmation & { label: string; disabled: boolean }) {
  return (
    <IconButton name="trash" label={label} variant="danger" disabled={disabled} onPress={() => confirmDelete(confirmation)} />
  );
}
