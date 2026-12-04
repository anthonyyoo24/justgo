// Stands in for expo-notifications under Jest, whose native module does not
// load there. It keeps iOS permission and the scheduled requests in memory.
type Status = 'granted' | 'denied' | 'undetermined';
type Request = {
  identifier: string;
  content: { title?: string; body?: string; data?: Record<string, unknown> };
  trigger: { type: string; date: number };
};

export const IosAuthorizationStatus = {
  NOT_DETERMINED: 0,
  DENIED: 1,
  AUTHORIZED: 2,
  PROVISIONAL: 3,
  EPHEMERAL: 4,
} as const;
export const SchedulableTriggerInputTypes = { DATE: 'date' } as const;

const iosOf = {
  granted: IosAuthorizationStatus.AUTHORIZED,
  denied: IosAuthorizationStatus.DENIED,
  undetermined: IosAuthorizationStatus.NOT_DETERMINED,
};
const state = {
  permission: 'granted' as Status,
  /** What the iOS prompt answers. */
  answer: 'granted' as Status,
  scheduled: new Map<string, Request>(),
};
const statusOf = (status: Status) => ({
  status,
  granted: status === 'granted',
  canAskAgain: status === 'undetermined',
  expires: 'never',
  ios: { status: iosOf[status] },
});

export const notificationsFake = {
  state,
  scheduled: () => [...state.scheduled.values()],
  reset() {
    state.permission = 'granted';
    state.answer = 'granted';
    state.scheduled.clear();
  },
};

export const setNotificationHandler = () => {};
export const getPermissionsAsync = () =>
  Promise.resolve(statusOf(state.permission));
export const requestPermissionsAsync = () => {
  if (state.permission === 'undetermined') state.permission = state.answer;
  return Promise.resolve(statusOf(state.permission));
};
export const getAllScheduledNotificationsAsync = () =>
  Promise.resolve(notificationsFake.scheduled());
export const scheduleNotificationAsync = (request: Request) => {
  state.scheduled.set(request.identifier, request);
  return Promise.resolve(request.identifier);
};
export const cancelScheduledNotificationAsync = (identifier: string) => {
  state.scheduled.delete(identifier);
  return Promise.resolve();
};
