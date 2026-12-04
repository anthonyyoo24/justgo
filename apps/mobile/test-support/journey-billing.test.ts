import { createJourneyBilling } from './journey-billing';

const monthly = 'com.anthonyyoo.justgo.pro.monthly';
const annual = 'com.anthonyyoo.justgo.pro.annual';

it('signs a purchase at the fixture store for the current owner, and answers as StoreKit would', async () => {
  const fetcher = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          transactionId: '4100000000000001',
          originalTransactionId: '4100000000000001',
        }),
        { status: 200 },
      ),
    ),
  );
  const { billing, control } = createJourneyBilling({
    apiUrl: 'http://127.0.0.1:3000/functions/v1/api/',
    fetcher,
  });
  await expect(billing.products([annual, 'unknown', monthly])).resolves.toEqual(
    [
      {
        productId: annual,
        price: '$59.99',
        amount: 59.99,
        currency: 'USD',
        locale: 'en_US',
      },
      {
        productId: monthly,
        price: '$12.99',
        amount: 12.99,
        currency: 'USD',
        locale: 'en_US',
      },
    ],
  );
  await expect(billing.restore()).resolves.toEqual({
    kind: 'restored',
    transactionId: null,
  });

  billing.changeOwner('5f0c6a1e-0000-4000-8000-000000000001');
  await expect(billing.purchase(annual)).resolves.toEqual({
    kind: 'purchased',
    transactionId: '4100000000000001',
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, init] = fetcher.mock.calls[0] ?? [];
  expect(url).toBe(
    'http://127.0.0.1:3000/functions/v1/api/__fixtures/apple-transactions',
  );
  expect(JSON.parse(String(init?.body))).toEqual({
    appAccountToken: '5f0c6a1e-0000-4000-8000-000000000001',
    productId: annual,
    expiresInDays: 365,
  });
  await expect(billing.restore()).resolves.toEqual({
    kind: 'restored',
    transactionId: '4100000000000001',
  });

  // A chosen answer applies to the next purchase only, and signs nothing.
  for (const kind of ['pending', 'cancelled', 'failed'] as const) {
    control.answerNext(kind);
    await expect(billing.purchase(monthly)).resolves.toEqual({ kind });
  }
  await expect(billing.purchase('unknown')).resolves.toEqual({
    kind: 'failed',
  });
  expect(fetcher).toHaveBeenCalledTimes(1);

  fetcher.mockResolvedValueOnce(new Response('{}', { status: 503 }));
  await expect(billing.purchase(monthly)).resolves.toEqual({ kind: 'failed' });
  fetcher.mockRejectedValueOnce(new Error('offline'));
  await expect(billing.purchase(monthly)).resolves.toEqual({ kind: 'failed' });
});

it('closes a paywall at once and sends nothing, since journeys have no paywall screen', async () => {
  const fetcher = jest.fn<Promise<Response>, Parameters<typeof fetch>>();
  const { billing } = createJourneyBilling({
    apiUrl: 'http://127.0.0.1:3000/functions/v1/api/',
    fetcher,
  });
  await expect(billing.present('start_challenge')).resolves.toEqual({
    kind: 'declined',
  });
  expect(fetcher).not.toHaveBeenCalled();
});
