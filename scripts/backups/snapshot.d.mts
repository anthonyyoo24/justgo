import type { ClientBase } from 'pg';

export const ledgerTables: Readonly<Record<string, string>>;
export const oldestBackupPrefix: string;
export function reviewedMigrations(
  directory?: string,
): { tag: string; hash: string; created_at: string }[];
export function ledgerTablesThrough(
  tag: string,
  directory?: string,
): Record<string, string>;
export function migrationPrefixDigest(tag: string, directory?: string): string;
export function verifyMigrationRegistry(
  client: Pick<ClientBase, 'query'>,
  directory?: string,
): Promise<{ migrationTag: string; migrationDigest: string }>;
export function captureLedger(
  client: ClientBase,
  metadata: Readonly<Record<string, string>>,
): Promise<string>;
