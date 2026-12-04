import express from 'express';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DAILY_TRANSFER_LIMIT, MAX_FAILED_LOGINS, store } from './store.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ enableTestApi = process.env.ENABLE_TEST_API === '1' } = {}) {
  const app = express();
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(path.join(here, 'public'), { extensions: ['html'] }));

  const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });

  // ---- auth -------------------------------------------------------------
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body ?? {};
    if (!username || !password) return fail(res, 400, 'MISSING_CREDENTIALS', 'Enter your username and password.');

    const user = store.db.users[String(username).trim().toLowerCase()];
    // Same message for unknown user and wrong password so usernames can't be enumerated
    const invalid = () => fail(res, 401, 'INVALID_CREDENTIALS', 'Username or password is incorrect.');
    if (!user) return invalid();
    if (user.locked) return fail(res, 423, 'ACCOUNT_LOCKED', 'Your access is locked. Call us to unlock it.');

    if (user.password !== password) {
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED_LOGINS) {
        user.locked = true;
        return fail(res, 423, 'ACCOUNT_LOCKED', 'Too many attempts. Your access is now locked.');
      }
      return invalid();
    }

    user.failedLogins = 0;
    const token = store.createSession(user.username);
    res.cookie('session', token, { httpOnly: true, sameSite: 'strict' });
    res.json({ token, user: { username: user.username, name: user.name } });
  });

  // Accept the token from the Authorization header (API clients) or the cookie (browser)
  function auth(req, res, next) {
    const header = req.get('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : readCookie(req, 'session');
    const user = store.userForToken(token);
    if (!user) return fail(res, 401, 'UNAUTHENTICATED', 'Please sign in.');
    req.user = user;
    req.token = token;
    next();
  }

  app.post('/api/auth/logout', auth, (req, res) => {
    store.endSession(req.token);
    res.clearCookie('session').status(204).end();
  });

  app.get('/api/me', auth, (req, res) => {
    res.json({ username: req.user.username, name: req.user.name });
  });

  // ---- accounts ---------------------------------------------------------
  app.get('/api/accounts', auth, (req, res) => {
    res.json(store.accountsFor(req.user.username));
  });

  app.get('/api/accounts/:id/transactions', auth, (req, res) => {
    const account = store.accountsFor(req.user.username).find((a) => a.id === req.params.id);
    // 404 rather than 403 for someone else's account: don't confirm it exists
    if (!account) return fail(res, 404, 'ACCOUNT_NOT_FOUND', 'Account not found.');
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    res.json(store.transactionsFor(account.id, limit));
  });

  // ---- transfers --------------------------------------------------------
  app.post('/api/transfers', auth, (req, res) => {
    const { fromAccountId, toAccountId, amount, memo = '' } = req.body ?? {};
    const own = store.accountsFor(req.user.username);
    const from = own.find((a) => a.id === fromAccountId);
    const to = own.find((a) => a.id === toAccountId);

    if (!from || !to) return fail(res, 404, 'ACCOUNT_NOT_FOUND', 'Choose accounts you own.');
    if (from.id === to.id) return fail(res, 422, 'SAME_ACCOUNT', 'From and To accounts must be different.');

    const cents = toCents(amount);
    if (cents === null) return fail(res, 422, 'INVALID_AMOUNT', 'Enter an amount like 25 or 25.50.');
    if (cents <= 0) return fail(res, 422, 'INVALID_AMOUNT', 'Amount must be greater than zero.');
    if (cents > from.balance) return fail(res, 422, 'INSUFFICIENT_FUNDS', 'Not enough money in the From account.');

    const usedToday = store.transferredToday(req.user.username);
    if (usedToday + cents > DAILY_TRANSFER_LIMIT) {
      const left = (DAILY_TRANSFER_LIMIT - usedToday) / 100;
      return fail(res, 422, 'DAILY_LIMIT', `This exceeds your daily limit. You can transfer up to $${left.toFixed(2)} more today.`);
    }
    if (String(memo).length > 50) return fail(res, 422, 'MEMO_TOO_LONG', 'Memo can be at most 50 characters.');

    const now = new Date().toISOString();
    const confirmation = `TR${Date.now().toString(36).toUpperCase()}`;
    from.balance -= cents;
    to.balance += cents;
    const description = memo ? `Transfer: ${memo}` : `Transfer to ${to.nickname}`;
    store.db.transactions.push(
      { id: randomUUID(), accountId: from.id, date: now, description, amount: -cents, kind: 'transfer-out', confirmation },
      { id: randomUUID(), accountId: to.id, date: now, description: `Transfer from ${from.nickname}`, amount: cents, kind: 'transfer-in', confirmation },
    );

    res.status(201).json({ confirmation, amount: cents, from: { id: from.id, balance: from.balance }, to: { id: to.id, balance: to.balance } });
  });

  // ---- test support -----------------------------------------------------
  if (enableTestApi) {
    // Never enabled in a real deployment; lets each test start from known data
    app.post('/api/test/reset', (_req, res) => {
      store.reset();
      res.status(204).end();
    });

    // Creates a throwaway customer so parallel tests never share balances or lockout counters
    app.post('/api/test/customers', (req, res) => {
      const { name = 'Test Customer', accounts = [], locked = false } = req.body ?? {};
      const username = `qa-${randomUUID().slice(0, 8)}`;
      const password = `Pw-${randomUUID().slice(0, 12)}`;
      store.db.users[username] = { username, password, name, failedLogins: locked ? 3 : 0, locked };
      const created = accounts.map((a, i) => {
        const account = {
          id: `${(a.type ?? 'CHQ').slice(0, 3).toUpperCase()}-${username.slice(3, 7)}${i}`,
          owner: username,
          type: a.type ?? 'Chequing',
          nickname: a.nickname ?? `${a.type ?? 'Chequing'} ${i + 1}`,
          balance: a.balance ?? 0,
        };
        store.db.accounts.push(account);
        return account;
      });
      res.status(201).json({ username, password, name, accounts: created });
    });
  }

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  // body-parser errors would otherwise come back as an HTML stack trace
  app.use((err, _req, res, next) => {
    if (err.type === 'entity.too.large') return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
    if (err.type === 'entity.parse.failed') return fail(res, 400, 'INVALID_JSON', 'Request body is not valid JSON.');
    return next(err);
  });
  return app;
}

export function toCents(value) {
  const text = String(value ?? '').trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

function readCookie(req, name) {
  const match = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return match?.slice(name.length + 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Maple Ledger demo on http://localhost:${port}`));
}
