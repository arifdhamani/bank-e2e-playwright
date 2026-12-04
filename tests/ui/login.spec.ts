import { expect, test } from '../fixtures/test';

test.describe('Sign in', () => {
  test('customer can sign in and sees their name @smoke', async ({ loginPage, dashboard, customer }) => {
    await loginPage.goto();
    await loginPage.signIn(customer.username, customer.password);

    await dashboard.waitForLoad();
    await expect(dashboard.greeting).toHaveText('Hi, Asha');
    await expect(dashboard.accounts).toHaveCount(2);
  });

  test('username is case-insensitive and trimmed', async ({ loginPage, dashboard, customer }) => {
    await loginPage.goto();
    await loginPage.signIn(`  ${customer.username.toUpperCase()} `, customer.password);
    await dashboard.waitForLoad();
  });

  test('wrong password shows a generic error and clears the field', async ({ loginPage, customer }) => {
    await loginPage.goto();
    await loginPage.signIn(customer.username, 'not-the-password');

    await loginPage.expectError('Username or password is incorrect.');
    await expect(loginPage.password).toHaveValue('');
    await expect(loginPage.password).toBeFocused();
  });

  test('unknown user gets the same message as a wrong password', async ({ loginPage }) => {
    // different messages would let an attacker enumerate valid usernames
    await loginPage.goto();
    await loginPage.signIn('no.such.user', 'whatever');
    await loginPage.expectError('Username or password is incorrect.');
  });

  test('access locks after three failed attempts', async ({ loginPage, customer }) => {
    await loginPage.goto();
    for (let attempt = 1; attempt <= 2; attempt++) {
      await loginPage.signIn(customer.username, `wrong-${attempt}`);
      await loginPage.expectError('Username or password is incorrect.');
    }
    await loginPage.signIn(customer.username, 'wrong-3');
    await loginPage.expectError('Too many attempts. Your access is now locked.');

    // the correct password no longer works either
    await loginPage.signIn(customer.username, customer.password);
    await loginPage.expectError(/locked/);
  });

  test('empty form is rejected without a server round-trip error page', async ({ loginPage }) => {
    await loginPage.goto();
    await loginPage.submit.click();
    await loginPage.expectError('Enter your username and password.');
  });
});

test.describe('Session', () => {
  test('dashboard redirects to sign-in when not authenticated @smoke', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/$/);
  });

  test('sign out ends the session', async ({ page, signedIn }) => {
    await signedIn.signOut.click();
    await expect(page).toHaveURL(/\/$/);

    // back button / direct URL must not show cached account data
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/$/);
  });
});
