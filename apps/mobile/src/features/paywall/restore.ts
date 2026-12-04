import { showMessageToast } from '../../platform/toast/Toast';

export const restoreUnavailableMessage =
  'Restoring purchases isn’t available yet.';

/** Restore until P16-9 wires the paywall's own restore. */
export function showRestoreUnavailable() {
  showMessageToast('activity', restoreUnavailableMessage);
}
