import {
  DailyReminders,
  dailyRemindersKey,
  parseDailyReminders,
  suggestedDailyReminders,
  unsetDailyReminders,
  type DailyReminderTimes,
} from './daily-reminders';
import type {
  LocalNotifications,
  ReminderPermission,
  ScheduledNotification,
} from './local-notifications.types';

type Scheduled = ScheduledNotification & { hour?: number; minute?: number };

function fakeNotifications(permission: ReminderPermission = 'granted') {
  const scheduled = new Map<string, Scheduled>();
  const calls: string[] = [];
  const state = { permission, answer: 'granted' as ReminderPermission };
  const notifications: LocalNotifications = {
    permission: () => Promise.resolve(state.permission),
    requestPermission: () => {
      calls.push('request');
      if (state.permission === 'undetermined') state.permission = state.answer;
      return Promise.resolve(state.permission);
    },
    scheduled: () => Promise.resolve([...scheduled.values()]),
    schedule: (request) => {
      calls.push(`schedule ${request.id}`);
      scheduled.set(request.id, { id: request.id, data: request.data });
      return Promise.resolve();
    },
    scheduleDaily: (request) => {
      calls.push(`daily ${request.id} ${request.hour}:${request.minute}`);
      scheduled.set(request.id, {
        id: request.id,
        data: request.data,
        hour: request.hour,
        minute: request.minute,
      });
      return Promise.resolve();
    },
    cancel: (id) => {
      calls.push(`cancel ${id}`);
      scheduled.delete(id);
      return Promise.resolve();
    },
  };
  return { notifications, scheduled, calls, state };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: jest.fn((key: string) => Promise.resolve(items.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      items.set(key, value);
      return Promise.resolve();
    }),
  };
}

const trial = {
  id: 'justgo.trial-reminder',
  data: { kind: 'trial-reminder', owner: 'a', remindAt: 1 },
};

const evening = (hour: number, minute: number): DailyReminderTimes => ({
  ...unsetDailyReminders,
  evening: { on: true, time: { hour, minute } },
});

async function started(
  device: ReturnType<typeof fakeNotifications>,
  storage = memoryStorage(),
) {
  const reminders = new DailyReminders({
    notifications: device.notifications,
    storage,
  });
  reminders.start();
  await reminders.refresh();
  return reminders;
}

describe('DailyReminders', () => {
  it('shows every reminder off and schedules nothing before anyone saves', async () => {
    const device = fakeNotifications();
    const reminders = await started(device);
    expect(reminders.getSnapshot()).toMatchObject({
      loaded: true,
      chosen: false,
      times: unsetDailyReminders,
      permission: 'granted',
    });
    expect(device.calls).toEqual([]);
  });

  it('schedules each reminder that is on at its own time, every day', async () => {
    const device = fakeNotifications();
    const storage = memoryStorage();
    const reminders = await started(device, storage);
    await expect(reminders.save(suggestedDailyReminders)).resolves.toBe(
      'granted',
    );
    expect(device.calls).toEqual([
      'daily justgo.daily-reminder.morning 8:0',
      'daily justgo.daily-reminder.evening 19:0',
    ]);
    expect(
      parseDailyReminders(storage.items.get(dailyRemindersKey) ?? null),
    ).toEqual(suggestedDailyReminders);
    expect(reminders.getSnapshot()).toMatchObject({
      chosen: true,
      times: suggestedDailyReminders,
      saving: false,
    });
  });

  it('changes nothing when it reconciles the same choice again', async () => {
    const device = fakeNotifications();
    const storage = memoryStorage({
      [dailyRemindersKey]: JSON.stringify(suggestedDailyReminders),
    });
    const reminders = await started(device, storage);
    device.calls.length = 0;
    await reminders.refresh();
    await reminders.save(suggestedDailyReminders);
    const relaunched = await started(device, storage);
    await relaunched.refresh();
    expect(device.calls).toEqual([]);
    expect([...device.scheduled.keys()]).toEqual([
      'justgo.daily-reminder.morning',
      'justgo.daily-reminder.evening',
    ]);
  });

  it('moves a reminder whose time changed and cancels one turned off', async () => {
    const device = fakeNotifications();
    const reminders = await started(device);
    await reminders.save(suggestedDailyReminders);
    device.calls.length = 0;
    await reminders.save(evening(21, 15));
    expect(device.calls).toEqual([
      'cancel justgo.daily-reminder.morning',
      'cancel justgo.daily-reminder.evening',
      'daily justgo.daily-reminder.evening 21:15',
    ]);
  });

  it('never touches the trial reminder', async () => {
    const device = fakeNotifications();
    device.scheduled.set(trial.id, trial);
    const reminders = await started(device);
    await reminders.save(suggestedDailyReminders);
    await reminders.save(unsetDailyReminders);
    device.state.permission = 'denied';
    await reminders.refresh();
    expect(device.scheduled.get(trial.id)).toBe(trial);
    expect(device.calls.some((call) => call.includes('trial'))).toBe(false);
  });

  it('cancels its reminders when iOS permission is turned off', async () => {
    const device = fakeNotifications();
    const reminders = await started(device);
    await reminders.save(suggestedDailyReminders);
    device.state.permission = 'denied';
    await reminders.refresh();
    expect(device.scheduled.size).toBe(0);
    expect(reminders.getSnapshot()).toMatchObject({
      permission: 'denied',
      times: suggestedDailyReminders,
    });
    device.state.permission = 'provisional';
    await reminders.refresh();
    expect(device.scheduled.size).toBe(2);
  });

  it('asks iOS only when a reminder is on and iOS has not asked', async () => {
    const device = fakeNotifications('undetermined');
    const reminders = await started(device);
    await reminders.save(unsetDailyReminders);
    expect(device.calls).toEqual([]);
    await expect(reminders.save(evening(19, 0))).resolves.toBe('granted');
    expect(device.calls).toEqual([
      'request',
      'daily justgo.daily-reminder.evening 19:0',
    ]);
  });

  it('keeps the choice but schedules nothing when the person declines', async () => {
    const device = fakeNotifications('undetermined');
    device.state.answer = 'denied';
    const reminders = await started(device);
    await expect(reminders.save(suggestedDailyReminders)).resolves.toBe(
      'denied',
    );
    expect(device.scheduled.size).toBe(0);
    expect(reminders.getSnapshot().chosen).toBe(true);
    device.calls.length = 0;
    await reminders.save(suggestedDailyReminders);
    expect(device.calls).toEqual([]);
  });

  it.each([
    ['not JSON', '{'],
    [
      'a missing slot',
      JSON.stringify({ morning: unsetDailyReminders.morning }),
    ],
    ['an impossible time', JSON.stringify(evening(24, 0))],
    ['a string switch', JSON.stringify(evening(8, 0)).replace('true', '"yes"')],
  ])('reads %s as no saved choice', async (_, saved) => {
    const device = fakeNotifications();
    const reminders = await started(
      device,
      memoryStorage({ [dailyRemindersKey]: saved }),
    );
    expect(reminders.getSnapshot()).toMatchObject({
      loaded: true,
      chosen: false,
      times: unsetDailyReminders,
    });
  });

  it('leaves the schedule alone when the saved choice cannot be read', async () => {
    const device = fakeNotifications();
    device.scheduled.set('justgo.daily-reminder.morning', {
      id: 'justgo.daily-reminder.morning',
      data: { kind: 'daily-reminder', slot: 'morning', hour: 8, minute: 0 },
    });
    const storage = memoryStorage();
    // Launch and the first foreground both fail to read it.
    storage.getItem
      .mockRejectedValueOnce(new Error('disk'))
      .mockRejectedValueOnce(new Error('disk'));
    const reminders = await started(device, storage);
    expect(reminders.getSnapshot()).toMatchObject({
      loaded: false,
      error: 'load',
    });
    expect(device.calls).toEqual([]);
    await reminders.refresh();
    expect(reminders.getSnapshot()).toMatchObject({
      loaded: true,
      error: null,
    });
    expect(device.calls).toEqual(['cancel justgo.daily-reminder.morning']);
  });

  it('reports a failed save and schedules nothing new', async () => {
    const device = fakeNotifications();
    const storage = memoryStorage();
    storage.setItem.mockRejectedValueOnce(new Error('disk'));
    const reminders = await started(device, storage);
    await expect(reminders.save(suggestedDailyReminders)).rejects.toThrow(
      'disk',
    );
    expect(reminders.getSnapshot()).toMatchObject({
      chosen: false,
      saving: false,
      error: 'save',
    });
    expect(device.calls).toEqual([]);
  });

  it('saves the choice on web and schedules nothing', async () => {
    const storage = memoryStorage();
    const reminders = new DailyReminders({ notifications: null, storage });
    reminders.start();
    await reminders.refresh();
    await expect(reminders.save(suggestedDailyReminders)).resolves.toBe(
      'unavailable',
    );
    expect(reminders.getSnapshot()).toMatchObject({
      chosen: true,
      permission: 'unavailable',
    });
    expect(storage.items.has(dailyRemindersKey)).toBe(true);
  });
});
