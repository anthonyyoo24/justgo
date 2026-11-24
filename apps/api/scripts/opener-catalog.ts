// Writes the opener catalog the app ships, read from a freshly migrated
// loopback justgo_test. Run it after any migration that changes the catalog:
//   pnpm --filter @justgo/api exec tsx --env-file=.env scripts/opener-catalog.ts
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Pool } from 'pg';
import type { ChallengeCard } from '@justgo/contracts';
import { localTestDatabaseUrl } from './local-test-database.js';

export const bundledCatalogPath = fileURLToPath(
  new URL(
    '../../mobile/src/features/challenges/catalog/bundled-catalog.json',
    import.meta.url,
  ),
);

export type OpenerCatalog = {
  cards: ChallengeCard[];
  retired: ChallengeCard[];
};

/** Active placements match `/v1/challenges`; retired ones stay for history. */
export async function readOpenerCatalog(
  db: Pick<Pool, 'query'>,
): Promise<OpenerCatalog> {
  const { rows } = await db.query<ChallengeCard & { active: boolean }>(
    `select v.id,c.id as "challengeId",c.level_id as "levelId",v.venue_id as venue,v.position,c.text,c.subtext,c.duration_seconds as "durationSeconds",(v.active and c.active) as active
     from justgo.venue_cards v join justgo.challenges c on c.id=v.challenge_id
     where c.level_id='level-1' order by v.venue_id,v.position,v.id`,
  );
  const catalog: OpenerCatalog = { cards: [], retired: [] };
  for (const { active, ...card } of rows)
    (active ? catalog.cards : catalog.retired).push(card);
  return catalog;
}

export function formatOpenerCatalog(catalog: OpenerCatalog) {
  return `${JSON.stringify(catalog, null, 2)}\n`;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const pool = new Pool({
    connectionString: localTestDatabaseUrl(process.env.MIGRATION_DATABASE_URL)
      .href,
  });
  try {
    await writeFile(
      bundledCatalogPath,
      formatOpenerCatalog(await readOpenerCatalog(pool)),
    );
  } finally {
    await pool.end();
  }
}
