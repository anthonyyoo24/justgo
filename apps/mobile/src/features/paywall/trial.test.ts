import { billingDateLabel, reminderDay, trialDays } from './trial';

it('bills on the local calendar day a week after the trial starts', () => {
  expect(billingDateLabel(new Date(2026, 10, 27, 9, 30))).toBe('Dec 4, 2026');
  expect(billingDateLabel(new Date(2026, 11, 28, 23, 59))).toBe(
    'Jan 4, 2027',
  );
});

it('keeps the calendar day across a daylight-saving change', () => {
  expect(billingDateLabel(new Date(2026, 2, 5, 0, 30))).toBe('Mar 12, 2026');
  expect(billingDateLabel(new Date(2026, 9, 29, 23, 30))).toBe('Nov 5, 2026');
});

it('sends the reminder before billing starts', () => {
  expect(reminderDay).toBeLessThan(trialDays);
});
