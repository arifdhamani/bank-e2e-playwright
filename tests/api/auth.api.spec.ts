import { expect, test } from '../fixtures/test';

test.describe('POST /api/auth/login', () => {
  test('returns a token and the display name', async ({ api, customer }) => {
    const res = await api.login(customer.username, customer.password);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      token: expect.stringMatching(/^[0-9a-f-]{36}$/),
      user: { username: customer.username, name: 'Asha Verma' },
    });
    // never echo the password back
    expect(JSON.stringify(body)).not.toContain(customer.password);
  });

  test('sets an httpOnly, SameSite=Strict session cookie', async ({ api, customer }) => {
    const res = await api.login(customer.username, customer.password);
    const cookie = res.headers()['set-cookie'];
    expect(cookie).toMatch(/^session=/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
  });

  test('400 when fields are missing', async ({ request }) => {
    const res = await request.post('/api/auth/login', { data: { username: 'x' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error.code).toBe('MISSING_CREDENTIALS');
  });

  test('423 for a locked customer even with the right password', async ({ api }) => {
    const locked = await api.createCustomer([], { locked: true });
    const res = await api.login(locked.username, locked.password);
    expect(res.status()).toBe(423);
    expect((await res.json()).error.code).toBe('ACCOUNT_LOCKED');
  });

  test('a successful login resets the failed-attempt counter', async ({ api, customer }) => {
    await api.login(customer.username, 'wrong');
    await api.login(customer.username, 'wrong');
    expect((await api.login(customer.username, customer.password)).status()).toBe(200);
    // two more failures should not lock, because the counter went back to zero
    await api.login(customer.username, 'wrong');
    expect((await api.login(customer.username, 'wrong')).status()).toBe(401);
  });
});

test.describe('authorization', () => {
  test('401 without a token', async ({ request }) => {
    const res = await request.get('/api/accounts');
    expect(res.status()).toBe(401);
  });

  test('401 with a made-up token', async ({ request }) => {
    const res = await request.get('/api/accounts', {
      headers: { authorization: 'Bearer 00000000-0000-0000-0000-000000000000' },
    });
    expect(res.status()).toBe(401);
  });

  test("a customer can't read another customer's transactions", async ({ api, customer }) => {
    const other = await api.createCustomer([{ balance: 100 }]);
    await api.loginAs(customer);

    const res = await api.transactions(other.accounts[0].id);
    // 404, not 403: the API shouldn't confirm the account exists
    expect(res.status()).toBe(404);
  });
});
