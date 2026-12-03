import { randomUUID } from 'expo-crypto';
import { ApiError } from '../../lib/network/http';
import { normalizeReflectionText, type FeelingCode } from '@justgo/contracts';
import type { AccountRepository } from '../../data/activity/repository';

type Form = { feeling: FeelingCode | null; text: string };
export type ReflectionSnapshot = Form & {
  phase: 'ready' | 'missing';
  editing: boolean;
  submitting: boolean;
  dismissOpen: boolean;
  error: string | null;
};
const normalizedText = normalizeReflectionText;
const same = (a: Form, b: Form) =>
  a.feeling === b.feeling && normalizedText(a.text) === normalizedText(b.text);

/** React-form state only: explicit submissions enter the account repository. */
export class ReflectionController {
  private listeners = new Set<() => void>();
  private alive = true;
  private finished = false;
  private snapshot: ReflectionSnapshot;
  private saved: Form;
  private pending: Promise<void> | undefined;
  private submittedIdentity: { id: string; form: Form } | undefined;
  private unsubscribe: (() => void) | undefined;
  constructor(
    private readonly repository: Pick<
      AccountRepository,
      'getAttempt' | 'submitReflection' | 'store'
    >,
    private readonly attemptId: string,
    private readonly onFinished: () => void,
    private readonly options: {
      id?: () => string;
      isCurrent?: () => boolean;
      /** Runs once per write that reached the phone, never for a no-op close. */
      onSaved?: () => void;
    } = {},
  ) {
    const attempt = repository.getAttempt(attemptId);
    this.saved = {
      feeling: attempt?.reflection?.feeling ?? null,
      text: attempt?.reflection?.text ?? '',
    };
    this.snapshot = {
      ...this.saved,
      phase: attempt ? 'ready' : 'missing',
      editing: !!attempt?.reflection,
      submitting: false,
      dismissOpen: false,
      error: null,
    };
  }
  connect() {
    if (this.unsubscribe || !this.alive) return;
    const refresh = () => {
      const latest = this.repository.getAttempt(this.attemptId);
      if (!latest || this.snapshot.submitting) return;
      const form = {
        feeling: latest.reflection?.feeling ?? null,
        text: latest.reflection?.text ?? '',
      };
      const untouched = same(this.snapshot, this.saved);
      const feelingUntouched = this.snapshot.feeling === this.saved.feeling;
      this.saved = form;
      if (this.snapshot.phase === 'missing')
        this.update({
          ...form,
          phase: 'ready',
          editing: !!latest.reflection,
          error: null,
        });
      else if (untouched)
        this.update({ ...form, editing: !!latest.reflection });
      // Keep a feeling the user picked here; follow one they have not touched.
      else if (latest.reflection)
        this.update({
          editing: true,
          ...(feelingUntouched && { feeling: latest.reflection.feeling }),
        });
    };
    this.unsubscribe = this.repository.store.subscribe(refresh);
    // Hydration may also finish between constructing the controller and connecting.
    refresh();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;
  hasChanges = () => !same(this.snapshot, this.saved);
  private update(value: Partial<ReflectionSnapshot>) {
    if (!this.alive) return;
    this.snapshot = { ...this.snapshot, ...value };
    this.listeners.forEach((listener) => listener());
  }
  setFeeling = (feeling: FeelingCode | null) => {
    // A saved feeling can change at any time (Anthony, 2026-12-02).
    if (this.snapshot.submitting || this.snapshot.phase !== 'ready') return;
    this.update({ feeling, error: null });
  };
  setText = (text: string) => {
    if (this.snapshot.phase === 'ready') this.update({ text, error: null });
  };
  private finish() {
    if (!this.alive || this.finished || this.options.isCurrent?.() === false)
      return;
    this.finished = true;
    this.onFinished();
  }
  close = () => {
    if (this.snapshot.submitting) return;
    if (same(this.snapshot, this.saved)) this.finish();
    else this.update({ dismissOpen: true });
  };
  keepEditing = () => this.update({ dismissOpen: false });
  discard = () => {
    if (!this.snapshot.submitting) this.finish();
  };
  submit = (): Promise<void> => {
    if (this.pending) return this.pending;
    if (
      this.snapshot.phase !== 'ready' ||
      !this.alive ||
      this.finished ||
      this.options.isCurrent?.() === false
    )
      return Promise.resolve();
    const submitted: Form = {
      feeling: this.snapshot.feeling,
      text: this.snapshot.text,
    };
    if (same(submitted, this.saved)) {
      this.finish();
      return Promise.resolve();
    }
    if (submitted.text.length > 10000) {
      this.update({
        error: 'Keep your reflection to 10,000 characters or fewer.',
      });
      return Promise.resolve();
    }
    if (!submitted.feeling && !normalizedText(submitted.text)) {
      if (!this.snapshot.editing) this.finish();
      else
        this.update({
          error: 'Add a feeling or some text to keep this reflection.',
        });
      return Promise.resolve();
    }
    const submissionId =
      this.submittedIdentity && same(submitted, this.submittedIdentity.form)
        ? this.submittedIdentity.id
        : (this.options.id ?? randomUUID)();
    this.submittedIdentity = { id: submissionId, form: submitted };
    const patch = {
      feeling: submitted.feeling,
      text: normalizedText(submitted.text),
    };
    this.update({ submitting: true, error: null });
    this.pending = (async () => {
      try {
        await this.repository.submitReflection(
          this.attemptId,
          submissionId,
          patch,
        );
        if (!this.alive || this.options.isCurrent?.() === false) return;
        this.submittedIdentity = undefined;
        const latest = this.repository.getAttempt(this.attemptId)?.reflection;
        this.saved = {
          feeling: latest?.feeling ?? null,
          text: latest?.text ?? '',
        };
        this.options.onSaved?.();
        // Typing can continue during a slow phone write. Never navigate away from newer input.
        if (same(this.snapshot, submitted)) this.finish();
        else
          this.update({
            editing: !!latest,
            feeling: this.saved.feeling,
            dismissOpen: false,
          });
      } catch (error) {
        if (this.alive)
          this.update({
            error:
              error instanceof ApiError && error.code === 'STORAGE'
                ? 'Couldn’t save on this phone. Your writing is still here. Free some storage and try again.'
                : 'Check your reflection and try saving again.',
          });
      } finally {
        this.pending = undefined;
        this.update({ submitting: false });
      }
    })();
    return this.pending;
  };
  dispose() {
    this.alive = false;
    this.unsubscribe?.();
    this.listeners.clear();
  }
}
