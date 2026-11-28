type Prescription = { sets: number; reps: string };

export function formatPrescription({ sets, reps }: Prescription): string {
  return `${sets} × ${reps}`;
}

/** Written out for screen readers, which read "×" and "-" inconsistently. */
export function describePrescription({ sets, reps }: Prescription): string {
  return `${sets} ${sets === 1 ? 'set' : 'sets'}, ${reps.replace(/-/g, ' to ')} reps`;
}
