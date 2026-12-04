import { accessResponseSchema, type AccessResponse } from '@justgo/contracts';
import { z } from 'zod';
import type { JournalStorage } from '../../data/activity/model';
import type {
  AccountClient,
  GuestAccountClient,
} from '../../lib/network/account-client';
import { ApiError } from '../../lib/network/http';

export type AccessOwner = { id: string; kind: 'account' | 'guest' };
/**
 * The API's answer to an App Store transaction: `conflict` when another
 * signed-in account holds it, `refused` when the App Store does not know it or
 * the API rejects it, and `failed` when the API could not be asked or the
 * owner changed while it answered. Only `failed` is worth asking again.
 */
export type PurchaseVerification =
  'verified' | 'unpaid' | 'conflict' | 'refused' | 'failed';

const refreshAfterMs = 5 * 60_000;
const savedAccessSchema = z
  .object({
    version: z.literal(1),
    owner: z
      .object({ id: z.string(), kind: z.enum(['account', 'guest']) })
      .strict(),
    // Device time when the answer arrived. The server's checkedAt is never
    // compared with the device clock, so a phone clock behind the server
    // still accepts a fresh answer.
    receivedAt: z.number().int().nonnegative(),
    access: accessResponseSchema,
  })
  .strict();
type SavedAccess = z.infer<typeof savedAccessSchema>;

const sameOwner = (a: AccessOwner | null, b: AccessOwner | null) =>
  a?.id === b?.id && a?.kind === b?.kind;
const isFresh = (saved: SavedAccess | null, now: number) =>
  !!saved && saved.receivedAt <= now && now - saved.receivedAt < refreshAfterMs;
/** The server's remaining time, counted from receipt. A clock set back before receipt fails closed. */
const grantsAccess = (saved: SavedAccess | null, now: number) =>
  saved?.access.status === 'verified' &&
  saved.receivedAt <= now &&
  now - saved.receivedAt <
    Date.parse(saved.access.expiresAt) - Date.parse(saved.access.checkedAt);

/**
 * The API-verified access of the current owner, saved per owner so it works
 * offline until its verified expiry. It only ever requires access: nothing on
 * the phone can grant it.
 */
export class PaidAccess {
  private owner: AccessOwner | null = null;
  private saved: SavedAccess | null = null;
  private generation = 0;
  private hydrating = false;
  private hydration: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<() => void>();
  private check: Promise<void> | null = null;
  private writes: Promise<void> = Promise.resolve();
  constructor(
    private readonly options: {
      url: string | undefined;
      storage: JournalStorage;
      client: AccountClient;
      /** A guest's server account. Without it a guest reads the guest route. */
      guestClient?: GuestAccountClient | null;
      now?: () => number;
    },
  ) {}
  private now() {
    return (this.options.now ?? Date.now)();
  }
  private key(owner: AccessOwner) {
    // Account erasure removes this namespace. Adoption, backups and sync copy
    // explicit activity records, never this key.
    return `justgo:v1:${owner.id}:access:${owner.kind}:${encodeURIComponent(this.options.url ?? '')}`;
  }
  ownerId() {
    return this.owner?.id ?? null;
  }
  /** The current owner's saved answer, or null before one arrives. It starts no check. */
  answer(): AccessResponse | null {
    return this.saved?.access ?? null;
  }
  /** False while the current owner's saved answer is still being read. */
  loaded() {
    return !this.hydrating;
  }
  /** Calls the listener when the owner, its loading or its saved answer changes. */
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private emit() {
    for (const listener of [...this.listeners]) listener();
  }
  /** Whether the saved verification still grants access, without starting a check. */
  hasAccess() {
    return grantsAccess(this.saved, this.now());
  }
  changeOwner(owner: AccessOwner | null) {
    if (sameOwner(this.owner, owner)) return;
    this.owner = owner;
    this.saved = null;
    this.check = null;
    const generation = ++this.generation;
    this.hydrating = !!owner;
    this.hydration = owner
      ? this.hydrate(owner, generation)
      : Promise.resolve();
    this.emit();
    void this.refresh();
  }
  private async hydrate(owner: AccessOwner, generation: number) {
    try {
      const raw = await this.options.storage.getItem(this.key(owner));
      const parsed =
        raw === null ? null : savedAccessSchema.safeParse(JSON.parse(raw));
      if (
        parsed?.success &&
        sameOwner(parsed.data.owner, owner) &&
        generation === this.generation
      ) {
        this.saved = parsed.data;
        this.emit();
      }
    } catch {
      // An unreadable snapshot counts as missing, so the next check replaces it.
    }
    if (generation === this.generation) {
      this.hydrating = false;
      this.emit();
    }
  }
  /** Checks with the API when the snapshot is missing or older than five minutes. Concurrent calls share one check. */
  refresh(): Promise<void> {
    if (!this.owner) return Promise.resolve();
    this.check ??= this.verify(this.owner, this.generation, false);
    return this.check;
  }
  /** Checks with the API even when the snapshot is fresh, after any running check, as a restore needs. */
  async recheck(): Promise<void> {
    while (this.check) await this.check;
    if (!this.owner) return;
    this.check = this.verify(this.owner, this.generation, true);
    return this.check;
  }
  private async verify(owner: AccessOwner, generation: number, force: boolean) {
    try {
      await this.hydration;
      if (
        generation !== this.generation ||
        (!force && isFresh(this.saved, this.now()))
      )
        return;
      const { client, guestClient } = this.options;
      let access;
      try {
        access =
          owner.kind === 'account'
            ? await client.request('/v1/access', accessResponseSchema)
            : guestClient
              ? await guestClient.request('/v1/access', accessResponseSchema)
              : await client.requestGuest(
                  '/v1/guest/access',
                  accessResponseSchema,
                );
      } catch {
        // A failed check never replaces a saved verification.
        return;
      }
      if (generation !== this.generation || access.status === 'unavailable')
        return;
      const saved: SavedAccess = {
        version: 1,
        owner,
        receivedAt: this.now(),
        access,
      };
      this.saved = saved;
      this.writes = this.writes
        .then(() =>
          this.options.storage.setItem(this.key(owner), JSON.stringify(saved)),
        )
        .catch(() => {});
      this.emit();
    } finally {
      // Cleared before the promise settles, so a trigger that arrives later starts a new check.
      if (generation === this.generation) this.check = null;
    }
  }
  /**
   * Asks the API to verify an App Store transaction for the current owner, as
   * its own account or guest account. Only a verified answer refreshes the
   * saved access, and through `/v1/access`, so nothing on the phone grants it.
   * With `ownerId`, an owner that is no longer current asks nothing.
   */
  async verifyPurchase(
    transactionId: string,
    ownerId?: string,
  ): Promise<PurchaseVerification> {
    const owner = this.owner;
    const generation = this.generation;
    // A guest without a server account has no owner to verify for.
    const client =
      owner?.kind === 'account'
        ? this.options.client
        : this.options.guestClient;
    if (!owner || !client) return 'failed';
    if (ownerId !== undefined && owner.id !== ownerId) return 'failed';
    let answer;
    try {
      answer = await client.request(
        '/v1/billing/verifications',
        accessResponseSchema,
        { method: 'POST', body: { transactionId } },
      );
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'CONFLICT') return 'conflict';
        if (error.code === 'NOT_FOUND' || error.code === 'INVALID_REQUEST')
          return 'refused';
      }
      return 'failed';
    }
    if (generation !== this.generation) return 'failed';
    switch (answer.status) {
      case 'verified':
        await this.recheck();
        return 'verified';
      case 'unpaid':
        return 'unpaid';
      case 'unavailable':
        return 'failed';
    }
  }
  /** Whether the saved verification still grants access. A refusal starts an online check. */
  canStart() {
    if (grantsAccess(this.saved, this.now())) return true;
    void this.refresh();
    return false;
  }
  /** Resolves once every saved snapshot reached storage, so an erase cannot race a late write. */
  async settled() {
    let writes;
    do {
      writes = this.writes;
      await writes;
    } while (writes !== this.writes);
  }
}
