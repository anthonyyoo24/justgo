/** What iOS allows. `provisional` delivers quietly to Notification Center. */
export type ReminderPermission =
  'granted' | 'provisional' | 'denied' | 'undetermined';

export type ScheduledNotification = {
  id: string;
  data: Record<string, unknown>;
};

export type LocalNotifications = {
  permission(): Promise<ReminderPermission>;
  /** Shows the iOS prompt when the person has not answered it yet. */
  requestPermission(): Promise<ReminderPermission>;
  scheduled(): Promise<ScheduledNotification[]>;
  schedule(request: {
    id: string;
    title: string;
    body: string;
    /** Device time in milliseconds. */
    date: number;
    data: Record<string, string | number>;
  }): Promise<void>;
  /** Repeats every day at this local hour and minute, in the phone's time zone. */
  scheduleDaily(request: {
    id: string;
    title: string;
    body: string;
    hour: number;
    minute: number;
    data: Record<string, string | number>;
  }): Promise<void>;
  cancel(id: string): Promise<void>;
};
