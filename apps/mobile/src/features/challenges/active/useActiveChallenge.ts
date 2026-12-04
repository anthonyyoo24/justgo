import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChallengeController, ChallengeStart } from '../controller';
import { useHapticFeedback } from '../../../platform/haptics/haptics';

const currentTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** React-owned unfinished activity, with synchronous guards before React commits. */
export function useActiveChallenge(
  controller: ChallengeController,
  {
    canStart,
    unlock,
    now = Date.now,
    timeZone = currentTimeZone,
  }: {
    canStart: () => boolean;
    /**
     * Asks to unlock a start that access refused, as the paywall does. True
     * means access may now allow it, and the start is checked again.
     */
    unlock?: () => Promise<boolean>;
    now?: () => number;
    timeZone?: () => string;
  },
) {
  const feedback = useHapticFeedback();
  const [active, setActive] = useState<ChallengeStart | null>(null);
  const current = useRef<ChallengeStart | null>(null);
  const alive = useRef(true);
  const completedFeedback = useRef<ChallengeStart | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      current.current = null;
    };
  }, []);
  const clear = useCallback(() => {
    current.current = null;
    if (alive.current) setActive(null);
  }, []);
  /** The front queue when a swipe in `direction` would act now, else null. */
  const actionable = useCallback(
    (direction: -1 | 1, checkAccess = true) => {
      const state = controller.getSnapshot();
      const queue = state.queues[state.selected];
      if (
        !alive.current ||
        current.current ||
        state.saving ||
        state.success ||
        !queue?.cards.length ||
        (direction === 1 && checkAccess && !canStart())
      )
        return null;
      return { selected: state.selected, queue };
    },
    [controller, canStart],
  );
  // The deck calls this the moment a card is released, before its exit
  // animation, so the tap lands with the gesture. A refused swipe stays silent.
  const onCommit = useCallback(
    (direction: -1 | 1) => {
      if (actionable(direction))
        feedback(direction === 1 ? 'accept' : 'decline');
    },
    [actionable, feedback],
  );
  const onAction = useCallback(
    async (direction: -1 | 1) => {
      let target = actionable(direction);
      // Only a start refused by access alone goes to unlock, and the start is
      // checked again afterwards, since the deck may have moved meanwhile.
      if (!target && direction === 1 && unlock && actionable(1, false)) {
        if (await unlock()) target = actionable(1);
      }
      if (!target) return;
      if (direction === -1) controller.skip();
      else {
        const start = {
          card: { ...target.queue.cards[0]! },
          startedAt: new Date(now()).toISOString(),
          startTimeZone: timeZone(),
          turn: target.queue.turn,
        };
        current.current = start;
        setActive(start);
      }
      return controller.getSnapshot().queues[target.selected]?.turn;
    },
    [controller, actionable, unlock, now, timeZone],
  );
  const finish = useCallback(
    async (outcome: 'completed' | 'given_up') => {
      const start = current.current;
      if (!alive.current || !start) return;
      if (outcome === 'given_up') {
        if (controller.getSnapshot().completionStarted) return;
        feedback('decline');
        controller.skip(start.card.venue, start.card.id);
        clear();
      } else {
        // The controller/repository retain accepted submissions and own failures.
        await controller.complete(start);
        if (
          alive.current &&
          current.current === start &&
          controller.getSnapshot().success &&
          completedFeedback.current !== start
        ) {
          completedFeedback.current = start;
          feedback('completed');
        }
      }
    },
    [controller, clear, feedback],
  );
  return { active, onAction, onCommit, finish, clear };
}
