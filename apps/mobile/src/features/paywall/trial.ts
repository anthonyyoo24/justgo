/** The annual plan's free trial, as the trial explainer describes it. */
export const trialDays = 7;
/** The day of the trial when the reminder notification arrives. */
export const reminderDay = 5;

/**
 * The local calendar day billing starts for a trial that starts at `start`,
 * written as "Dec 4, 2026". Adding days to the calendar date, not 24-hour
 * steps, keeps the day right across a daylight-saving change.
 */
export function billingDateLabel(start: number | Date) {
  const day = new Date(start);
  const billing = new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate() + trialDays,
  );
  return billing.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
