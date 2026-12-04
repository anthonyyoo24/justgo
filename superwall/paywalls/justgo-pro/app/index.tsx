import * as React from 'react';
import {
  useActions,
  useHaptics,
  useProducts,
  usePurchase,
  useTranslation,
  useVariables,
} from 'superwall/hooks';

const CHALLENGE_DAYS = 60;
const TERMS_URL = 'https://justgo-legal.anthonyyoo24.workers.dev/terms/';
const PRIVACY_URL = 'https://justgo-legal.anthonyyoo24.workers.dev/privacy/';
const BENEFITS = [
  'benefit1',
  'benefit2',
  'benefit3',
  'benefit4',
  'benefit5',
  'benefit6',
] as const;

type Plan = 'annual' | 'monthly';

// The app may pass `start_date` (an ISO day) as a placement param; otherwise
// the challenge starts today. One rule: start date + 60 days.
const finishDate = (start: unknown) => {
  const parsed =
    typeof start === 'string' ? new Date(`${start}T12:00:00`) : new Date();
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  base.setDate(base.getDate() + CHALLENGE_DAYS);
  return base.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const Check = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const Shield = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 2.5l7.5 3v5.6c0 4.6-3.1 8.3-7.5 10.4-4.4-2.1-7.5-5.8-7.5-10.4V5.5z"
      fill="var(--peach)"
    />
    <path
      d="M8.3 12.2l2.6 2.6 4.8-5"
      fill="none"
      stroke="var(--ink)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export default function Index() {
  const { restore, openUrl } = useActions();
  const { getProduct } = useProducts();
  const { purchase } = usePurchase();
  const { t } = useTranslation();
  const { params } = useVariables();
  const haptics = useHaptics();
  const [plan, setPlan] = React.useState<Plan>('annual');
  const [notice, setNotice] = React.useState<string>();

  // Store prices arrive at runtime. The board's figures stand in until the
  // project is connected to a Superwall app, which this spike never does.
  const annual = getProduct('annual')?.variables;
  const monthly = getProduct('monthly')?.variables;
  const trialDays = annual?.trialPeriodDays ?? 7;
  const annualPrice = annual?.price ?? '$59.99';
  const annualMonthly = annual?.monthlyPrice ?? '$5.00';
  const monthlyPrice = monthly?.price ?? '$9.99';

  const choose = (next: Plan) => {
    haptics.selection();
    setPlan(next);
  };

  return (
    <main className="page">
      <section className="content">
        <h1 className="display">{t('paywall.title')}</h1>
        <p className="subtitle">{t('paywall.subtitle')}</p>
        <p className="by-lead">{t('paywall.byLead')}</p>
        <p className="date-pill">{finishDate(params.start_date)}</p>
        <ul className="benefits">
          {BENEFITS.map((key) => (
            <li key={key}>
              <Check />
              <span>{t(`paywall.${key}`)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="sheet">
        <p className="reassurance">
          <Shield />
          <span>{t('paywall.reassurance')}</span>
        </p>
        <div className="plans" role="radiogroup">
          <button
            type="button"
            role="radio"
            aria-checked={plan === 'annual'}
            className="plan"
            onClick={() => choose('annual')}
          >
            <span className="badge">{t('paywall.save')}</span>
            <span className="plan-left">
              <span className="plan-name">{t('paywall.yearly')}</span>
              <span className="plan-note strong">
                {t('paywall.trial', { days: trialDays })}
              </span>
            </span>
            <span className="plan-right">
              <span className="plan-price">{annualPrice}</span>
              <span className="plan-note">
                {t('paywall.perMonth', { price: annualMonthly })}
              </span>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={plan === 'monthly'}
            className="plan"
            onClick={() => choose('monthly')}
          >
            <span className="plan-left">
              <span className="plan-name">{t('paywall.monthly')}</span>
              <span className="plan-note">{t('paywall.billedMonthly')}</span>
            </span>
            <span className="plan-right">
              <span className="plan-price">{monthlyPrice}</span>
              <span className="plan-note">{t('paywall.perMonthLong')}</span>
            </span>
          </button>
        </div>
        {notice ? (
          <p className="notice" role="status">
            {notice}
          </p>
        ) : null}
        <button
          type="button"
          className="cta"
          onClick={async () => {
            haptics.light();
            setNotice(undefined);
            const result = await purchase(plan);
            if (result.status === 'completed') haptics.success();
            else if (result.status === 'failed')
              setNotice(t('purchase.failed'));
          }}
        >
          <span className="display">
            {plan === 'annual'
              ? t('paywall.ctaTrial', {
                  price: annual?.trialPeriodPrice ?? '$0.00',
                })
              : t('paywall.ctaSubscribe')}
          </span>
          <svg
            className="arrow"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
        <p className="disclosure">
          {plan === 'annual'
            ? t('paywall.disclosureTrial', {
                days: trialDays,
                price: annualPrice,
                monthly: annualMonthly,
              })
            : t('paywall.disclosureMonthly', { price: monthlyPrice })}
        </p>
        <nav className="legal">
          <button type="button" onClick={() => openUrl(TERMS_URL)}>
            {t('paywall.terms')}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => openUrl(PRIVACY_URL)}>
            {t('paywall.privacy')}
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={async () => {
              setNotice(undefined);
              const result = await restore();
              if (result.status === 'restored') haptics.success();
              setNotice(
                result.status === 'restored'
                  ? t('restore.restored')
                  : t('restore.failed'),
              );
            }}
          >
            {t('paywall.restore')}
          </button>
        </nav>
      </section>
    </main>
  );
}
