export const countdownSeconds = 300;
// Derive the deadline from the frozen start; never decrement a counter.
export function remainingSeconds(startedAt: string, now: number) {
  const deadline = Date.parse(startedAt) + countdownSeconds * 1000;
  return Math.min(
    countdownSeconds,
    Math.max(0, Math.ceil((deadline - now) / 1000)),
  );
}
