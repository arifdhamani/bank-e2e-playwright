import { expect, test } from '../fixtures/test';

// Baselines live in visual.spec.ts-snapshots/ and are generated in CI's Linux container
// (fonts differ between OSes). To refresh them run the "Update visual baselines" workflow.

test('sign-in page', async ({ page, loginPage }) => {
  await loginPage.goto();
  await expect(page).toHaveScreenshot('sign-in.png');
});

test('sign-in error state', async ({ page, loginPage }) => {
  await loginPage.goto();
  await loginPage.signIn('nobody', 'nothing');
  await loginPage.expectError(/incorrect/);
  await expect(page.locator('.login')).toHaveScreenshot('sign-in-error.png');
});

test('dashboard', async ({ page, signedIn }) => {
  await expect(signedIn.accounts).toHaveCount(2);
  // generated usernames and dates change every run, so mask them
  await expect(page).toHaveScreenshot('dashboard.png', {
    mask: [page.locator('.account .id'), page.locator('#tx-body')],
    fullPage: true,
  });
});
