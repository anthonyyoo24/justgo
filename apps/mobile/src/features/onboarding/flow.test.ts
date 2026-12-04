import { parseAnswers, togglePick, isAnswered } from './answers';
import {
  nextStep,
  previousStep,
  pruneHiddenAnswers,
  shownStepFrom,
  shownSteps,
  stepIds,
  stepProgress,
} from './flow';

describe('the onboarding flow table', () => {
  it('lists 41 unique steps from Hey to the plan', () => {
    expect(stepIds).toHaveLength(41);
    expect(new Set(stepIds).size).toBe(41);
    expect(stepIds[0]).toBe('hey');
    expect(stepIds.at(-1)).toBe('plan');
  });

  it('skips the approach steps after "None yet"', () => {
    const answers = { approachCount: 'none-yet' } as const;
    expect(shownSteps(answers)).not.toContain('approach-outcome');
    expect(shownSteps(answers)).not.toContain('contact');
    expect(nextStep('approach-count', answers)).toBe('attraction');
    expect(nextStep('approach-count', { approachCount: '1-5' })).toBe(
      'approach-outcome',
    );
  });

  it('skips the number steps after "Never" asking', () => {
    const answers = { approachCount: '1-5', askNumber: 'never' } as const;
    expect(shownSteps(answers)).not.toContain('contact');
    expect(shownSteps(answers)).toContain('ask-when');
  });

  it('moves Back over loaders and stops at the first screen', () => {
    expect(previousStep('recharge', {})).toBe('fact-in-person');
    expect(previousStep('hey', {})).toBeNull();
  });

  it('resumes a hidden saved step on the next shown one', () => {
    expect(shownStepFrom('contact', { approachCount: 'none-yet' })).toBe(
      'attraction',
    );
    expect(shownStepFrom('quick', {})).toBe('quick');
  });

  it('counts progress among the shown steps only, with no bar on bare steps', () => {
    expect(stepProgress('hey', {})).toBeNull();
    const all = stepProgress('attraction', { approachCount: '1-5' });
    const skipped = stepProgress('attraction', { approachCount: 'none-yet' });
    expect(skipped?.of).toBeLessThan(all?.of ?? 0);
    expect(skipped?.step).toBeLessThan(all?.step ?? 0);
    expect(stepProgress('plan', {})?.fraction).toBe(1);
  });

  it('drops the answers of a branch the user left', () => {
    expect(
      pruneHiddenAnswers({
        approachCount: 'none-yet',
        approachOutcome: 'brushed-off',
        name: 'Sam',
      }),
    ).toEqual({ approachCount: 'none-yet', name: 'Sam' });
  });
});

describe('the onboarding answers', () => {
  it('keeps only saved answers that fit their question', () => {
    expect(
      parseAnswers({
        name: 'Sam',
        ageRange: 'not-an-option',
        recharge: 4,
        attraction: 11,
        learnedFrom: { picks: ['books', 'nothing'] },
        hopes: { picks: ['partner'] },
        committedOn: '2026-13-45',
        unknown: true,
      }),
    ).toEqual({ name: 'Sam', recharge: 4, hopes: { picks: ['partner'] } });
    expect(parseAnswers('junk')).toEqual({});
  });

  it('lets "Nothing" clear the other picks, and any other pick clear it', () => {
    const books = togglePick('learnedFrom', undefined, 'books');
    const nothing = togglePick('learnedFrom', books, 'nothing');
    expect(nothing).toEqual({ picks: ['nothing'] });
    expect(togglePick('learnedFrom', nothing, 'youtube')).toEqual({
      picks: ['youtube'],
    });
  });

  it('drops a write-in when its option is unpicked', () => {
    const picked = {
      picks: ['books', 'youtube'] as const,
      writeIns: { books: 'Models' },
    };
    expect(togglePick('learnedFrom', picked, 'books')).toEqual({
      picks: ['youtube'],
    });
    expect(togglePick('learnedFrom', picked, 'tiktok')).toEqual({
      picks: ['books', 'youtube', 'tiktok'],
      writeIns: { books: 'Models' },
    });
  });

  it('accepts no blank name and no empty picks', () => {
    expect(isAnswered({ name: '  ' }, 'name')).toBe(false);
    expect(isAnswered({ hopes: { picks: [] } }, 'hopes')).toBe(false);
    expect(isAnswered({ recharge: 0 }, 'recharge')).toBe(true);
  });
});
