import { useRef, useState } from 'react';

import { showDialog } from '@/components/dialog';

export function useDetailUpdate(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function update(title: string, write: () => Promise<void>, after?: () => void) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    let saved = false;
    try {
      await write();
      saved = true;
    } catch (cause) {
      showDialog({ title, message: (cause as Error).message });
    }
    try {
      // Re-read the stored order even after a failed drop to restore the list.
      if (!after) await reload();
      else if (saved) after();
    } catch (cause) {
      showDialog({ title: 'Could not refresh details', message: (cause as Error).message });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return { busy, update };
}
