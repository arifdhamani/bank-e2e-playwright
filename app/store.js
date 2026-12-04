// In-memory data for the demo bank. Amounts are integer cents everywhere; floats and money don't mix.

import { randomUUID } from 'node:crypto';

export const DAILY_TRANSFER_LIMIT = 300000; // $3,000.00
export const MAX_FAILED_LOGINS = 3;

function seed() {
  const today = new Date();
  const daysAgo = (n) => new Date(today.getTime() - n * 86400000).toISOString();

  return {
    users: {
      'priya.shah': {
        username: 'priya.shah', password: 'Maple#2026', name: 'Priya Shah', failedLogins: 0, locked: false,
      },
      'ben.carter': {
        username: 'ben.carter', password: 'Ledger!77', name: 'Ben Carter', failedLogins: 0, locked: false,
      },
      'locked.user': {
        username: 'locked.user', password: 'Whatever1!', name: 'Locked User', failedLogins: 3, locked: true,
      },
    },
    accounts: [
      { id: 'CHQ-1001', owner: 'priya.shah', type: 'Chequing', nickname: 'Everyday Chequing', balance: 245075 },
      { id: 'SAV-1002', owner: 'priya.shah', type: 'Savings', nickname: 'High Interest Savings', balance: 1280000 },
      { id: 'TFSA-1003', owner: 'priya.shah', type: 'TFSA', nickname: 'TFSA', balance: 700000 },
      { id: 'CHQ-2001', owner: 'ben.carter', type: 'Chequing', nickname: 'Chequing', balance: 9050 },
    ],
    transactions: [
      { id: randomUUID(), accountId: 'CHQ-1001', date: daysAgo(1), description: 'Payroll deposit', amount: 312500 },
      { id: randomUUID(), accountId: 'CHQ-1001', date: daysAgo(2), description: 'Grocery store', amount: -8743 },
      { id: randomUUID(), accountId: 'CHQ-1001', date: daysAgo(4), description: 'Hydro bill', amount: -11420 },
      { id: randomUUID(), accountId: 'SAV-1002', date: daysAgo(30), description: 'Interest', amount: 4211 },
      { id: randomUUID(), accountId: 'CHQ-2001', date: daysAgo(3), description: 'Coffee', amount: -550 },
    ],
    sessions: new Map(),
  };
}

let db = seed();

export const store = {
  get db() {
    return db;
  },
  reset() {
    db = seed();
  },

  createSession(username) {
    const token = randomUUID();
    db.sessions.set(token, { username, createdAt: Date.now() });
    return token;
  },
  userForToken(token) {
    const session = token && db.sessions.get(token);
    return session ? db.users[session.username] : null;
  },
  endSession(token) {
    db.sessions.delete(token);
  },

  accountsFor(username) {
    return db.accounts.filter((a) => a.owner === username);
  },
  transactionsFor(accountId, limit = 20) {
    return db.transactions
      .filter((t) => t.accountId === accountId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  },
  transferredToday(username) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const own = new Set(this.accountsFor(username).map((a) => a.id));
    return db.transactions
      .filter((t) => own.has(t.accountId) && t.kind === 'transfer-out' && new Date(t.date) >= start)
      .reduce((sum, t) => sum - t.amount, 0);
  },
};
