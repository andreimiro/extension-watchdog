/** Relative time for "Last check" (design-system section 7). */
export function relativeTime(fromIso: string, now: Date): string {
  const elapsedMs = now.getTime() - Date.parse(fromIso);
  if (elapsedMs < 60_000) return 'just now';
  const minutes = Math.floor(elapsedMs / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
