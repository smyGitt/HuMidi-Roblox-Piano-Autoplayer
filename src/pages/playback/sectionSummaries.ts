export function onCountSummary(switches: readonly boolean[]): string {
  return `${switches.filter(Boolean).length} on`;
}
