/** Shows a UTC `YYYY-MM-DD HH:MM:SS` as a local date, with the year only when it isn't this one. */
export function formatDate(startedAt: string) {
  const date = new Date(startedAt.replace(' ', 'T') + 'Z');
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year });
}
