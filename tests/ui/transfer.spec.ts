import cases from '../data/transfer-validation.json';
import { expect, test } from '../fixtures/test';
import { dollars } from '../support/money';

test.describe('Transfers between own accounts', () => {
  test('successful transfer updates both balances and history @smoke', async ({ signedIn, customer, api }) => {
    const [chequing, savings] = customer.accounts;

    await signedIn.transfer.send({ from: chequing.id, to: savings.id, amount: '250.50', memo: 'Rent buffer' });

    await expect(signedIn.transfer.result).toHaveText(/Transfer of \$250\.50 complete\. Confirmation TR[0-9A-Z]+/);
    await signedIn.expectBalance(chequing.id, dollars(1500 - 250.5));
    await signedIn.expectBalance(savings.id, dollars(5000 + 250.5));

    // newest transaction is on top
    await signedIn.openAccount(chequing.id);
    await expect(signedIn.transactions.first()).toContainText('Transfer: Rent buffer');
    await expect(signedIn.transactions.first()).toContainText('-$250.50');

    // and the backend agrees with what the UI shows
    await api.loginAs(customer);
    expect(await api.balance(chequing.id)).toBe(dollars(1249.5));
  });

  test('amount with thousands separator is accepted', async ({ signedIn, customer }) => {
    const [, savings] = customer.accounts;
    const [chequing] = customer.accounts;
    await signedIn.transfer.send({ from: savings.id, to: chequing.id, amount: '1,000' });
    await expect(signedIn.transfer.result).toContainText('Transfer of $1,000.00 complete');
  });

  test('transferring the exact balance leaves zero', async ({ signedIn, customer }) => {
    const [chequing, savings] = customer.accounts;
    await signedIn.transfer.send({ from: chequing.id, to: savings.id, amount: '1500' });
    await signedIn.expectBalance(chequing.id, 0);
  });

  test('same From and To account is blocked', async ({ signedIn, customer }) => {
    const [chequing] = customer.accounts;
    await signedIn.transfer.send({ from: chequing.id, to: chequing.id, amount: '10' });
    await expect(signedIn.transfer.result).toHaveText('From and To accounts must be different.');
  });

  for (const c of cases) {
    test(`rejects ${c.title}: "${c.amount}"`, async ({ signedIn, customer }) => {
      const [chequing, savings] = customer.accounts;
      await signedIn.transfer.send({ from: chequing.id, to: savings.id, amount: c.amount });

      await expect(signedIn.transfer.result).toHaveText(c.message);
      await expect(signedIn.transfer.result).toHaveAttribute('role', 'alert');
      // nothing moved
      await signedIn.expectBalance(chequing.id, dollars(1500));
    });
  }

  test('daily limit message shows the remaining amount', async ({ signedIn, customer }) => {
    const [chequing, savings] = customer.accounts;
    await signedIn.transfer.send({ from: savings.id, to: chequing.id, amount: '2800' });
    await expect(signedIn.transfer.result).toContainText('complete');

    await signedIn.transfer.send({ from: savings.id, to: chequing.id, amount: '200.01' });
    await expect(signedIn.transfer.result).toHaveText(
      'This exceeds your daily limit. You can transfer up to $200.00 more today.',
    );
  });

  test('memo longer than 50 characters is rejected by the API', async ({ signedIn, customer }) => {
    // BUG-14: the memo input allows 60 characters but the API caps it at 50, so the user only finds
    // out after submitting. Kept as an expected failure until the input's maxlength is fixed;
    // Playwright will flag this test the day the UI is corrected.
    test.fail(true, 'BUG-14 memo maxlength mismatch between UI (60) and API (50)');

    const [chequing, savings] = customer.accounts;
    await signedIn.transfer.memo.fill('x'.repeat(55));
    await expect(signedIn.transfer.memo).toHaveValue('x'.repeat(50));
    await signedIn.transfer.send({ from: chequing.id, to: savings.id, amount: '5' });
  });
});
