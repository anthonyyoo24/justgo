import type { ClientBase } from 'pg';

export function validateRecovery(
  ledger: unknown,
  evidence: unknown,
  artifacts: { databaseSha256: string; ledgerSha256: string },
): unknown;

export function reconcileLedger(
  client: ClientBase,
  ledger: unknown,
): Promise<{
  reconciled: true;
  writersMayOpen: false;
  providerAcceptanceRequired: true;
}>;
