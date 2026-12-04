import AxeBuilder from '@axe-core/playwright';

import { expect, test } from '../fixtures/test';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

test.describe('WCAG 2.1 AA', () => {
  test('sign-in page has no detectable violations', async ({ page, loginPage }) => {
    await loginPage.goto();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test('sign-in page with an error message', async ({ page, loginPage }) => {
    await loginPage.goto();
    await loginPage.signIn('nobody', 'nothing');
    await loginPage.expectError(/incorrect/);
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test('dashboard has no detectable violations', async ({ page, signedIn }) => {
    await expect(signedIn.accounts.first()).toBeVisible();
    await expect(page.locator('#tx-body tr').first()).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(results.violations).toEqual([]);
  });

  test('transfer form can be completed with the keyboard only', async ({ page, signedIn, customer }) => {
    const [chequing, savings] = customer.accounts;
    await signedIn.transfer.from.focus();
    await page.keyboard.press('Tab'); // -> To
    await expect(signedIn.transfer.to).toBeFocused();
    await page.keyboard.press('Tab'); // -> Amount
    await page.keyboard.type('12.34');
    await page.keyboard.press('Tab'); // -> Memo
    await page.keyboard.press('Tab'); // -> Transfer button
    await expect(signedIn.transfer.submit).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(signedIn.transfer.result).toContainText('Transfer of $12.34 complete');
    await signedIn.expectBalance(chequing.id, 150000 - 1234);
    await signedIn.expectBalance(savings.id, 500000 + 1234);
  });
});
