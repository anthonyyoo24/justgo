import { AsyncLocalStorage } from 'node:async_hooks';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

// Work deferred from inside a transaction keeps its store after commit, so the
// mark is a flag the transaction lowers when it returns. A nested transaction's
// mark points at the enclosing one, so its deferred work also waits for that.
type Mark = { open: boolean; outer: Mark | undefined };
const marks = new AsyncLocalStorage<Mark>();
const isOpen = (mark: Mark | undefined): boolean =>
  mark !== undefined && (mark.open || isOpen(mark.outer));

/** Provider I/O inside these transactions would hold the owner's row lock for a network round trip. */
export function ownerTransactions(db: NodePgDatabase): NodePgDatabase {
  const marked: NodePgDatabase = Object.create(db);
  marked.transaction = async (work, config) => {
    const mark: Mark = { open: true, outer: marks.getStore() };
    try {
      return await db.transaction(
        (tx) => marks.run(mark, () => work(tx)),
        config,
      );
    } finally {
      mark.open = false;
    }
  };
  return marked;
}

export function refuseInsideOwnerTransaction() {
  if (isOpen(marks.getStore()))
    throw new Error(
      'Provider I/O cannot run inside an owner transaction. Call it before IdentityService.withSession or after it returns.',
    );
}
