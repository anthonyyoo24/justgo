import type { AccessResponse } from '@justgo/contracts';
import type {
  LocalNotifications,
  ReminderPermission,
  ScheduledNotification,
} from './local-notifications.types';
import {
  annualProductId,
  reminderBody,
  reminderId,
  TrialReminder,
  type ReminderSource,
} from './trial-reminder';

const day = 24 * 60 * 60_000;
const start = Date.parse('2026-12-03T09:00:00.000Z');
const iso = (time: number) => new Date(time).toISOString();
const owner = '00000000-0000-4000-8000-000000000001';
const otherOwner = '00000000-0000-4000-8000-000000000002';

const trial = (
  endsAt: number,
  extra: Partial<{
    productId: string;
    trial: boolean;
    autoRenew: boolean;
  }> = {},
): AccessResponse => ({
  status: 'verified',
  checkedAt: iso(start),
  expiresAt: iso(endsAt),
  source: 'subscription',
  productId: annualProductId,
  trial: true,
  ...extra,
});

function fakeNotifications(permission: ReminderPermission = 'granted') {
  const scheduled = new Map<string, ScheduledNotification & { date: number }>();
  const calls: string[] = [];
  const state = { permission, answer: permission as ReminderPermission };
  const notifications: LocalNotifications = {
    permission: () => Promise.resolve(state.permission),
    requestPermission: () => {
      calls.push('request');
      if (state.permission === 'undetermined') state.permission = state.answer;
      return Promise.resolve(state.permission);
    },
    scheduled: () => Promise.resolve([...scheduled.values()]),
    schedule: (request) => {
      calls.push(`schedule ${iso(request.date)}`);
      scheduled.set(request.id, {
        id: request.id,
        data: request.data,
        date: request.date,
      });
      return Promise.resolve();
    },
    scheduleDaily: (request) => {
      calls.push(`daily ${request.id}`);
      return Promise.resolve();
    },
    cancel: (id) => {
      calls.push('cancel');
      scheduled.delete(id);
      return Promise.resolve();
    },
  };
  return { notifications, scheduled, calls, state };
}

function fakeSource(
  initial: {
    owner: string | null;
    answer: AccessResponse | null;
  } | null,
) {
  let current = initial;
  const listeners = new Set<() => void>();
  const source: ReminderSource = {
    current: () => current,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    source,
    set(next: typeof initial) {
      current = next;
      listeners.forEach((listener) => listener());
    },
  };
}

function memoryStorage(values = new Map<string, string>()) {
  return {
    values,
    getItem: (key: string) => Promise.resolve(values.get(key) ?? null),
    setItem: (key: string, value: string) => {
      values.set(key, value);
      return Promise.resolve();
    },
  };
}

async function setup(
  options: {
    answer?: AccessResponse | null;
    owner?: string | null;
    permission?: ReminderPermission;
    storage?: ReturnType<typeof memoryStorage>;
    notifications?: ReturnType<typeof fakeNotifications>;
    loading?: boolean;
  } = {},
) {
  let now = start;
  const device = options.notifications ?? fakeNotifications(options.permission);
  const access = fakeSource(
    options.loading
      ? null
      : {
          owner: options.owner === undefined ? owner : options.owner,
          answer:
            options.answer === undefined
              ? trial(start + 7 * day)
              : options.answer,
        },
  );
  const storage = options.storage ?? memoryStorage();
  const reminder = new TrialReminder({
    source: access.source,
    notifications: device.notifications,
    storage,
    now: () => now,
  });
  const stop = reminder.start();
  await reminder.refresh();
  return {
    reminder,
    device,
    access,
    storage,
    stop,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('TrialReminder', () => {
  it('schedules one reminder two days before a 7-day annual trial ends', async () => {
    const { device, reminder } = await setup();
    expect(device.calls).toEqual([`schedule ${iso(start + 5 * day)}`]);
    const [scheduled] = device.scheduled.values();
    expect(scheduled).toMatchObject({
      id: reminderId,
      data: { kind: 'trial-reminder', owner, remindAt: start + 5 * day },
    });
    expect(reminderBody).toBe(
      'Your JustGO free trial ends in 2 days. You can cancel in Settings before then.',
    );
    expect(reminder.getSnapshot()).toEqual({
      permission: 'granted',
      trialEndsAt: start + 7 * day,
      remindAt: start + 5 * day,
      explain: false,
    });
  });

  it('leaves the same reminder alone across launches', async () => {
    const device = fakeNotifications();
    const storage = memoryStorage();
    const first = await setup({ notifications: device, storage });
    first.stop();
    device.calls.length = 0;
    const second = await setup({ notifications: device, storage });
    await second.reminder.reconcile();
    expect(device.calls).toEqual([]);
    expect(device.scheduled.size).toBe(1);
  });

  it('reschedules when the trial end moves', async () => {
    const { device, access, reminder } = await setup();
    access.set({ owner, answer: trial(start + 8 * day) });
    await reminder.reconcile();
    expect(device.calls).toEqual([
      `schedule ${iso(start + 5 * day)}`,
      'cancel',
      `schedule ${iso(start + 6 * day)}`,
    ]);
    expect(reminder.getSnapshot().remindAt).toBe(start + 6 * day);
  });

  it.each([
    ['the trial converts', trial(start + 7 * day, { trial: false })],
    ['auto-renew turns off', trial(start + 7 * day, { autoRenew: false })],
    [
      'the plan changes to monthly',
      trial(start + 7 * day, {
        productId: 'com.anthonyyoo.justgo.pro.monthly',
      }),
    ],
    [
      'access becomes unpaid',
      { status: 'unpaid', checkedAt: iso(start) } as AccessResponse,
    ],
  ])('cancels when %s', async (_, answer) => {
    const { device, access, reminder } = await setup();
    access.set({ owner, answer });
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(0);
    expect(device.calls.at(-1)).toBe('cancel');
    expect(reminder.getSnapshot().remindAt).toBeNull();
  });

  it('keeps a renewing trial whose renewal answer has not arrived', async () => {
    const answer = trial(start + 7 * day);
    expect(answer).not.toHaveProperty('autoRenew');
    const { device } = await setup({ answer });
    expect(device.scheduled.size).toBe(1);
  });

  it('cancels on sign-out and schedules for the next owner only with its own trial', async () => {
    const { device, access, reminder } = await setup();
    access.set({ owner: null, answer: null });
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(0);
    access.set({ owner: otherOwner, answer: null });
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(0);
    access.set({ owner: otherOwner, answer: trial(start + 6 * day) });
    await reminder.reconcile();
    expect([...device.scheduled.values()][0]?.data).toMatchObject({
      owner: otherOwner,
      remindAt: start + 4 * day,
    });
  });

  it('moves the reminder to a switched owner with the same trial end', async () => {
    const { device, access, reminder } = await setup();
    access.set({ owner: otherOwner, answer: trial(start + 7 * day) });
    await reminder.reconcile();
    expect(device.calls.slice(-2)).toEqual([
      'cancel',
      `schedule ${iso(start + 5 * day)}`,
    ]);
  });

  it('keeps what is scheduled while the owner or its answer loads', async () => {
    const { device, access, reminder } = await setup();
    access.set(null);
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(1);
    expect(device.calls).toHaveLength(1);
  });

  it('keeps the owner’s reminder while its saved answer is missing', async () => {
    const { device, access, reminder } = await setup();
    access.set({ owner, answer: null });
    await reminder.reconcile();
    expect(device.calls).toEqual([`schedule ${iso(start + 5 * day)}`]);
    expect(reminder.getSnapshot()).toMatchObject({
      trialEndsAt: start + 7 * day,
      remindAt: start + 5 * day,
    });
    access.set({ owner, answer: trial(start + 7 * day) });
    await reminder.reconcile();
    expect(device.calls).toHaveLength(1);
  });

  it('schedules nothing once fewer than two days are left', async () => {
    const { device, reminder } = await setup({
      answer: trial(start + 2 * day - 1),
    });
    expect(device.scheduled.size).toBe(0);
    expect(reminder.getSnapshot()).toMatchObject({
      trialEndsAt: start + 2 * day - 1,
      remindAt: null,
      explain: false,
    });
  });

  it('cancels when the clock passes the reminder time before a refresh', async () => {
    const { device, reminder, advance } = await setup();
    advance(5 * day + 1);
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(0);
  });

  it('schedules with provisional permission and never prompts', async () => {
    const { device, reminder } = await setup({ permission: 'provisional' });
    expect(device.scheduled.size).toBe(1);
    expect(reminder.getSnapshot().explain).toBe(false);
    expect(device.calls).not.toContain('request');
  });

  describe('permission', () => {
    it('explains once, then asks iOS and schedules on yes', async () => {
      const device = fakeNotifications('undetermined');
      device.state.answer = 'granted';
      const { reminder, storage } = await setup({ notifications: device });
      expect(device.scheduled.size).toBe(0);
      expect(reminder.getSnapshot()).toMatchObject({
        permission: 'undetermined',
        explain: true,
        remindAt: null,
      });
      await reminder.requestPermission();
      expect(device.calls).toEqual([
        'request',
        `schedule ${iso(start + 5 * day)}`,
      ]);
      expect(reminder.getSnapshot()).toMatchObject({
        permission: 'granted',
        explain: false,
        remindAt: start + 5 * day,
      });
      expect([...storage.values.values()]).toEqual(['true']);
    });

    it('treats an iOS refusal as final and schedules nothing', async () => {
      const device = fakeNotifications('undetermined');
      device.state.answer = 'denied';
      const { reminder } = await setup({ notifications: device });
      await reminder.requestPermission();
      expect(device.scheduled.size).toBe(0);
      expect(reminder.getSnapshot()).toMatchObject({
        permission: 'denied',
        explain: false,
        remindAt: null,
        trialEndsAt: start + 7 * day,
      });
    });

    it('never explains with permission denied in iOS Settings', async () => {
      const { device, reminder } = await setup({ permission: 'denied' });
      expect(reminder.getSnapshot()).toMatchObject({
        permission: 'denied',
        explain: false,
      });
      expect(device.calls).toEqual([]);
    });

    it('does not ask again after Not now, even on a later launch', async () => {
      const device = fakeNotifications('undetermined');
      const storage = memoryStorage();
      const first = await setup({ notifications: device, storage });
      await first.reminder.dismiss();
      expect(first.reminder.getSnapshot().explain).toBe(false);
      first.stop();
      const second = await setup({ notifications: device, storage });
      expect(second.reminder.getSnapshot().explain).toBe(false);
      expect(device.calls).toEqual([]);
    });

    it('cancels after permission is turned off in iOS Settings and returns when it is back', async () => {
      const { device, reminder } = await setup();
      device.state.permission = 'denied';
      await reminder.refresh();
      expect(device.scheduled.size).toBe(0);
      expect(reminder.getSnapshot().permission).toBe('denied');
      device.state.permission = 'granted';
      await reminder.refresh();
      expect(device.scheduled.size).toBe(1);
    });

    it('does not explain without a trial', async () => {
      const { reminder } = await setup({
        permission: 'undetermined',
        answer: trial(start + 30 * day, { trial: false }),
      });
      expect(reminder.getSnapshot().explain).toBe(false);
    });
  });

  it('stops following access once stopped', async () => {
    const { device, access, reminder, stop } = await setup();
    stop();
    access.set({ owner: null, answer: null });
    await reminder.reconcile();
    expect(device.scheduled.size).toBe(1);
  });
});
