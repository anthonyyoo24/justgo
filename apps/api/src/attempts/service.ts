import { sql } from 'drizzle-orm';
import type { CreateAttempt } from '@justgo/contracts';
import type { IdentityService } from '../identity/service.js';
import { ApiError } from '../http/api-error.js';
import { projectCompletion, readAttempt, type Tx } from './model.js';
import {
  requireDataEpoch,
  rejectDeletedCompletion,
} from '../data-sync/epoch.js';
// Phase 16 supplies a database-backed projection of verified coverage at startedAt.
// Never perform provider network I/O inside this transaction or trust a phone premium flag.
export type UploadEligibilityReader = (
  tx: Tx,
  context: { userId: string; startedAt: string },
) => Promise<'eligible' | 'ineligible' | 'unavailable'>;
export const FUTURE_START_TOLERANCE_MS = 5 * 60_000;
export class AttemptService {
  constructor(
    private readonly identity: IdentityService,
    private readonly eligibility?: UploadEligibilityReader,
    private readonly now: () => number = Date.now,
  ) {}
  /**
   * Create one completed rep, or replay an identical owner-scoped attempt ID.
   * Existing records replay before coverage checks; new records require verified
   * start-time coverage and freeze the activity date in the captured start zone.
   */
  create(token: string, input: CreateAttempt) {
    return this.identity.withSession(token, async (tx, session) => {
      await requireDataEpoch(
        tx,
        session.userId,
        input.expectedEpoch,
        Boolean(session.authUserId),
      );
      await rejectDeletedCompletion(tx, session.userId, input.id);
      const old = await readAttempt(tx, session.userId, input.id);
      if (old) {
        const sameStart = (
          await tx.execute<{ same: boolean }>(
            sql`select started_at=${input.startedAt}::timestamptz as same from justgo.attempts where user_id=${session.userId} and id=${input.id}`,
          )
        ).rows[0]!.same;
        if (
          (old.challenge_id ?? undefined) !== input.challengeId ||
          (input.instruction !== undefined &&
            old.instruction !== input.instruction) ||
          old.venue_id !== input.venue ||
          !sameStart ||
          old.start_time_zone !== input.startTimeZone
        )
          throw new ApiError('CONFLICT', 409);
        return { attempt: projectCompletion(old), created: false };
      }
      if (Date.parse(input.startedAt) > this.now() + FUTURE_START_TOLERANCE_MS)
        throw new ApiError('INVALID_REQUEST', 400);
      const eligible = await this.eligibility?.(tx, {
        userId: session.userId,
        startedAt: input.startedAt,
      });
      if (eligible !== 'eligible')
        throw new ApiError(
          eligible === 'ineligible' ? 'ATTEMPT_INELIGIBLE' : 'UNAVAILABLE',
          eligible === 'ineligible' ? 403 : 503,
        );
      // A logged approach brings its own words. A catalog start takes them from
      // its placement, which stays valid after catalog deactivation or wording edits.
      const card =
        input.instruction !== undefined
          ? { level_id: 'level-1', instruction: input.instruction }
          : (
              await tx.execute<{
                level_id: string;
                instruction: string;
              }>(sql`select c.level_id,c.text as instruction from justgo.challenges c
        where c.id=${input.challengeId} and c.level_id='level-1' and exists(select 1 from justgo.venue_cards v where v.challenge_id=c.id and v.venue_id=${input.venue})`)
            ).rows[0];
      if (!card) throw new ApiError('INVALID_REQUEST', 400);
      // Accepted IDs replay above, including after an uncertain acknowledgement.
      await this.identity.rateLimitAccount(tx, session.userId, 'write');
      await tx.execute(sql`insert into justgo.attempts(user_id,id,challenge_id,venue_id,level_id,started_at,start_time_zone,instruction_snapshot,activity_date)
        values(${session.userId},${input.id},${input.challengeId ?? null},${input.venue},${card.level_id},${input.startedAt}::timestamptz,${input.startTimeZone},${card.instruction},
        to_char(${input.startedAt}::timestamptz at time zone ${input.startTimeZone},'YYYY-MM-DD'))`);
      return {
        attempt: projectCompletion(
          (await readAttempt(tx, session.userId, input.id))!,
        ),
        created: true,
      };
    });
  }
}
