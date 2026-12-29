type Prescription = { sets: number; reps: string };

export function formatPrescription({ sets, reps }: Prescription): string {
  return `${sets} × ${reps}`;
}

/** Written out for screen readers, which read "×" and "-" inconsistently. */
export function describePrescription({ sets, reps }: Prescription): string {
  return `${formatCount(sets, 'set')}, ${reps.replace(/-/g, ' to ')} reps`;
}

export function formatCount(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}
