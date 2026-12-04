import type { StoreBilling } from './superwall';

// Purchases happen only in the iOS app, so the web bundle loads no Superwall
// native module.
export function createSuperwallBilling(): StoreBilling | null {
  return null;
}
