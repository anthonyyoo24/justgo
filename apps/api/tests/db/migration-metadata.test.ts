import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { generateDrizzleJson } from 'drizzle-kit/api';
import { describe, expect, it } from 'vitest';
import * as schema from '../../src/db/schema/index.js';

const root = new URL('../../drizzle/', import.meta.url);
const repo = new URL('../../../../', import.meta.url);
/** The snapshot of the newest journal entry, which the schema must match. */
async function latestSnapshot() {
  const { entries } = JSON.parse(
    await readFile(new URL('meta/_journal.json', root), 'utf8'),
  ) as { entries: { idx: number }[] };
  const idx = String(entries.at(-1)!.idx).padStart(4, '0');
  return JSON.parse(
    await readFile(new URL(`meta/${idx}_snapshot.json`, root), 'utf8'),
  ) as {
    id: string;
    prevId: string;
    tables: Record<string, { columns: Record<string, unknown> }>;
  };
}
/**
 * Columns a later release drops. A release migrates before it deploys, so the
 * API it replaces still serves while a drop runs. Ship code that stops reading
 * a column first, and its drop migration in a later release
 * (docs/operations/SERVER_RELEASES.md#two-release-migrations). Until the drop
 * lands, no API source or release script names the column. The PR that adds
 * the drop removes its entry here.
 */
const retiringColumns: {
  table: string;
  column: string;
  property: string;
  issue: string;
}[] = [];
async function runtimeFiles() {
  const files: string[] = [];
  for (const [folder, extension] of [
    ['apps/api/src/', '.ts'],
    ['apps/api/scripts/', '.ts'],
    ['scripts/', '.mjs'],
  ] as const)
    for (const name of await readdir(new URL(folder, repo), {
      recursive: true,
    }))
      if (
        name.endsWith(extension) &&
        !/\.test\.m?[jt]s$/.test(name) &&
        !(folder === 'apps/api/src/' && name.startsWith('db/schema/'))
      )
        files.push(`${folder}${name}`);
  return files;
}
describe('reviewed migration history', () => {
  it('keeps the current declarative schema equal to its latest Drizzle snapshot', async () => {
    const generated = generateDrizzleJson(schema, undefined, ['justgo']);
    const saved = await latestSnapshot();
    expect({ ...generated, id: saved.id, prevId: saved.prevId }).toEqual(saved);
  });
  it('keeps each applied migration SQL and journal when unchanged, lists every journal entry as applied or unapplied and has one contract migration', async () => {
    const pins = 'apps/api/tests/db/fixtures/applied-migration-hashes.json';
    const { applied, unapplied } = JSON.parse(
      await readFile(
        new URL('./fixtures/applied-migration-hashes.json', import.meta.url),
        'utf8',
      ),
    ) as {
      applied: Record<string, { sha256: string; when: number }>;
      unapplied: string[];
    };
    const names = Object.keys(applied);
    const journal = JSON.parse(
      await readFile(new URL('meta/_journal.json', root), 'utf8'),
    ) as { entries: { tag: string; when: number }[] };
    expect(
      journal.entries.map((entry) => `${entry.tag}.sql`),
      `List each apps/api/drizzle/meta/_journal.json migration once, in journal order, in ${pins}. A new migration goes under "unapplied". Once a hosted database runs it, move it to "applied" with its \`shasum -a 256\` hash and journal \`when\`.`,
    ).toEqual([...names, ...unapplied]);
    const current: typeof applied = {};
    for (const { tag, when } of journal.entries.slice(0, names.length))
      current[`${tag}.sql`] = {
        sha256: createHash('sha256')
          .update(await readFile(new URL(`${tag}.sql`, root)))
          .digest('hex'),
        when,
      };
    expect(
      current,
      `A hosted database stored the SQL hash and journal \`when\` of each "applied" migration in ${pins}, and Drizzle runs a migration again once its \`when\` passes the newest one stored. If you changed an applied migration's SQL or journal entry, revert it and add a new migration. If you just moved this entry from "unapplied", fix the pin to the SQL hash and \`when\` of the commit the hosted database ran.`,
    ).toEqual(applied);
    expect(
      journal.entries.filter((entry) => /contract/i.test(entry.tag)),
    ).toHaveLength(1);
  });
  it('keeps every retiring column in the schema and out of API code until its drop lands', async () => {
    const saved = await latestSnapshot();
    const files = await runtimeFiles();
    expect(files.length).toBeGreaterThan(20);
    for (const { table, column, property, issue } of retiringColumns) {
      expect(
        Object.keys(saved.tables[`justgo.${table}`]?.columns ?? {}),
        `justgo.${table}.${column} left the schema. Remove its retiringColumns entry (${issue}) in the PR that drops it.`,
      ).toContain(column);
      const readers: string[] = [];
      for (const file of files) {
        const text = await readFile(new URL(file, repo), 'utf8');
        if (text.includes(column) || text.includes(property))
          readers.push(file);
      }
      expect(
        readers,
        `A later release drops justgo.${table}.${column} (${issue}), and the API this release replaces keeps serving while that migration runs. Stop reading it here.`,
      ).toEqual([]);
    }
  });
});
