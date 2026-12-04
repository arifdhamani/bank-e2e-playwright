import { expect, test } from '../fixtures/test';
import { BankApi, Customer } from '../support/BankApi';
import { dollars } from '../support/money';

test.describe('POST /api/transfers', () => {
  let customer: Customer;
  let api: BankApi;

  test.beforeEach(async ({ api: client }) => {
    customer = await client.createCustomer([
      { type: 'Chequing', balance: dollars(1000) },
      { type: 'Savings', balance: dollars(10000) },
    ]);
    api = await client.loginAs(customer);
  });

  const ids = () => customer.accounts.map((a) => a.id) as [string, string];

  test('201 moves money and returns both new balances', async () => {
    const [chq, sav] = ids();
    const res = await api.transfer({ fromAccountId: chq, toAccountId: sav, amount: '100.10' });

    expect(res.status()).toBe(201);
    expect(await res.json()).toMatchObject({
      confirmation: expect.stringMatching(/^TR[0-9A-Z]+$/),
      amount: 10010,
      from: { id: chq, balance: dollars(899.9) },
      to: { id: sav, balance: dollars(10100.1) },
    });
  });

  test('money is conserved across many small transfers (no float drift)', async () => {
    const [chq, sav] = ids();
    // 0.1 + 0.2 style bugs show up quickly with repeated cents
    for (let i = 0; i < 30; i++) {
      expect((await api.transfer({ fromAccountId: chq, toAccountId: sav, amount: '0.10' })).status()).toBe(201);
    }
    const after = await api.accounts();
    expect(after.reduce((sum, a) => sum + a.balance, 0)).toBe(dollars(11000));
    expect(after.find((a) => a.id === chq)?.balance).toBe(dollars(997));
  });

  test('both sides of the transfer appear in history with the same confirmation', async () => {
    const [chq, sav] = ids();
    const { confirmation } = await (await api.transfer({ fromAccountId: chq, toAccountId: sav, amount: 42, memo: 'test' })).json();

    const out = await (await api.transactions(chq, 1)).json();
    const inn = await (await api.transactions(sav, 1)).json();
    expect(out[0]).toMatchObject({ amount: -4200, confirmation, description: 'Transfer: test' });
    expect(inn[0]).toMatchObject({ amount: 4200, confirmation });
  });

  test('cannot transfer from an account you do not own', async ({ api: anon }) => {
    const stranger = await anon.createCustomer([{ balance: dollars(500) }]);
    const [chq] = ids();
    const res = await api.transfer({ fromAccountId: stranger.accounts[0].id, toAccountId: chq, amount: 1 });
    expect(res.status()).toBe(404);
  });

  // boundary values around the $3,000 daily limit
  for (const [amount, expected] of [
    ['2999.99', 201],
    ['3000.00', 201],
    ['3000.01', 422],
  ] as const) {
    test(`daily limit boundary: ${amount} -> ${expected}`, async () => {
      const [chq, sav] = ids();
      const res = await api.transfer({ fromAccountId: sav, toAccountId: chq, amount });
      expect(res.status()).toBe(expected);
    });
  }

  test('limit counts the running total for the day, not just one transfer', async () => {
    const [chq, sav] = ids();
    expect((await api.transfer({ fromAccountId: sav, toAccountId: chq, amount: 2000 })).status()).toBe(201);
    const res = await api.transfer({ fromAccountId: sav, toAccountId: chq, amount: 1000.01 });
    expect(res.status()).toBe(422);
    expect((await res.json()).error).toEqual({
      code: 'DAILY_LIMIT',
      message: 'This exceeds your daily limit. You can transfer up to $1000.00 more today.',
    });
  });

  test('rejects oversized request bodies', async ({ request }) => {
    const res = await request.post('/api/transfers', { data: { memo: 'x'.repeat(20_000) } });
    expect(res.status()).toBe(413);
    expect((await res.json()).error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  test('malformed JSON gets a JSON error, not a stack trace', async ({ request }) => {
    const res = await request.post('/api/transfers', {
      headers: { 'content-type': 'application/json' },
      data: '{"amount": 5,',
    });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.' } });
  });
});
