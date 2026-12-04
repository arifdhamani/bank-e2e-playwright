import { Locator, Page, expect } from '@playwright/test';

import { formatCad } from '../support/money';

export class DashboardPage {
  readonly greeting: Locator;
  readonly accounts: Locator;
  readonly transactions: Locator;
  readonly signOut: Locator;
  readonly transfer: TransferForm;

  constructor(private readonly page: Page) {
    this.greeting = page.getByTestId('greeting');
    this.accounts = page.getByTestId('accounts').getByRole('button');
    this.transactions = page.getByTestId('tx-row');
    this.signOut = page.getByRole('button', { name: 'Sign out' });
    this.transfer = new TransferForm(page);
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard');
    await this.waitForLoad();
  }

  async waitForLoad(): Promise<void> {
    await expect(this.page).toHaveURL(/\/dashboard$/);
    await expect(this.accounts.first()).toBeVisible();
  }

  balance(accountId: string): Locator {
    return this.page.getByTestId(`balance-${accountId}`);
  }

  async expectBalance(accountId: string, cents: number): Promise<void> {
    await expect(this.balance(accountId)).toHaveText(formatCad(cents));
  }

  async openAccount(accountId: string): Promise<void> {
    const card = this.page.getByTestId(`account-${accountId}`);
    await card.click();
    await expect(card).toHaveAttribute('aria-pressed', 'true');
  }
}

export class TransferForm {
  readonly from: Locator;
  readonly to: Locator;
  readonly amount: Locator;
  readonly memo: Locator;
  readonly submit: Locator;
  readonly result: Locator;

  constructor(page: Page) {
    const form = page.getByTestId('transfer-form');
    this.from = form.getByLabel('From');
    this.to = form.getByLabel('To', { exact: true });
    this.amount = form.getByLabel('Amount (CAD)');
    this.memo = form.getByLabel(/Memo/);
    this.submit = form.getByRole('button', { name: 'Transfer' });
    this.result = page.getByTestId('transfer-result');
  }

  async send(opts: { from: string; to: string; amount: string; memo?: string }): Promise<void> {
    await this.from.selectOption(opts.from);
    await this.to.selectOption(opts.to);
    await this.amount.fill(opts.amount);
    if (opts.memo !== undefined) await this.memo.fill(opts.memo);
    await this.submit.click();
  }
}
