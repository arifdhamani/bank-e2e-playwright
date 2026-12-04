import { test as base, expect } from '@playwright/test';

import { DashboardPage } from '../pages/DashboardPage';
import { LoginPage } from '../pages/LoginPage';
import { BankApi, Customer } from '../support/BankApi';
import { dollars } from '../support/money';

interface Fixtures {
  api: BankApi;
  loginPage: LoginPage;
  dashboard: DashboardPage;
  /** A fresh customer with chequing + savings, unique to this test. */
  customer: Customer;
  /** Same customer, already signed in in the browser. Skips the login UI for speed. */
  signedIn: DashboardPage;
}

export const test = base.extend<Fixtures>({
  api: async ({ request }, use) => {
    await use(new BankApi(request));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  dashboard: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },

  customer: async ({ api }, use) => {
    const customer = await api.createCustomer([
      { type: 'Chequing', nickname: 'Everyday Chequing', balance: dollars(1500) },
      { type: 'Savings', nickname: 'Rainy Day Savings', balance: dollars(5000) },
    ], { name: 'Asha Verma' });
    await use(customer);
  },

  signedIn: async ({ page, customer, dashboard }, use) => {
    // log in through the API using the page's own request context so the session cookie lands in the browser
    const res = await page.request.post('/api/auth/login', {
      data: { username: customer.username, password: customer.password },
    });
    expect(res.ok()).toBeTruthy();
    await dashboard.goto();
    await use(dashboard);
  },
});

export { expect };
