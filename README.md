# bank-e2e-playwright

[![E2E](https://github.com/arifdhamani/bank-e2e-playwright/actions/workflows/ci.yml/badge.svg)](https://github.com/arifdhamani/bank-e2e-playwright/actions/workflows/ci.yml)
![Playwright](https://img.shields.io/badge/Playwright-1.65-2EAD33)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6)

A test automation framework for an online banking app, built the way I'd set one up for a real
team: page objects, a typed API client, isolated test data, accessibility and visual checks, and a CI
pipeline that publishes a browsable report on every push.

The app under test (**Maple Ledger**) is a small Express + vanilla JS bank in `app/`. It has sign-in
with lockout, accounts, transaction history and transfers with real business rules. It's included so
the suite runs anywhere with `npm test` and no external dependency.

**Latest report:** https://arifdhamani.github.io/bank-e2e-playwright/

![Maple Ledger dashboard](docs/dashboard.png)

## What's covered

| Area | Specs | Highlights |
|---|---|---|
| API: auth | `tests/api/auth.api.spec.ts` | token shape, cookie flags (`HttpOnly`, `SameSite`), lockout, counter reset, no user enumeration, cross-customer access returns 404 |
| API: transfers | `tests/api/transfers.api.spec.ts` | boundary values on the $3,000 daily limit, running daily total, money conservation over 30 transfers (catches float rounding), double-entry history, payload limits, malformed JSON |
| UI: sign-in & session | `tests/ui/login.spec.ts` | happy path, case/whitespace handling, error states, 3-strike lockout, sign-out invalidates the session |
| UI: transfers | `tests/ui/transfer.spec.ts` | end-to-end transfer verified in the UI **and** through the API, 7 data-driven validation cases from JSON, daily limit messaging |
| Accessibility | `tests/a11y/` | axe-core WCAG 2.1 AA scan of every screen and error state, keyboard-only transfer |
| Visual | `tests/visual/` | screenshot comparison of key screens with dynamic data masked |
| Cross-browser | Firefox + mobile Safari (WebKit, iPhone 14) | everything tagged `@smoke` |

52 tests in total. The API, Chromium and a11y projects finish in about 20 seconds locally.

## Running it

```bash
npm ci
npx playwright install --with-deps
npm test                 # everything; the demo app starts automatically
npm run test:api         # API only (no browser)
npm run test:smoke       # @smoke on all browsers
npm run report           # open the last HTML report
```

Against a deployed environment instead of the local app:

```bash
BASE_URL=https://qa.example.com npx playwright test --project=api --project=chromium
```

## Design decisions

**Every test creates its own customer.** The `customer` fixture calls a test-only endpoint
(`POST /api/test/customers`) and gets back a fresh user with known balances. No test depends on
another, so the suite runs fully parallel and a lockout test can't break a transfer test. In a real
bank this would be a call to a test-data service or a seeded sandbox; the fixture is the only place
that would change.

**Set up through the API, verify through the UI (and sometimes both).** The `signedIn` fixture logs in
with an API call and drops the session cookie into the browser, so only the login specs pay for the
login UI. The main transfer test checks the balance on screen *and* asks the API, because a UI that
shows the right number from a stale cache is still a defect.

**Locators by role and label first, test IDs second.** `getByLabel('Amount (CAD)')` fails if someone
removes the `<label>`, which is an accessibility regression we want caught anyway. `data-testid` is
used where there's no stable accessible name (balances, result banners).

**Money is integer cents end to end.** The conservation test does 30 × $0.10 transfers and checks
the total, which would catch a `0.1 + 0.2` style bug if anyone ever switched to floats.

**Known defects stay visible.** `BUG-14` (the memo input allows 60 characters, the API allows 50) is
written as a `test.fail()` with the ticket in the annotation. It shows up in the report as an expected
failure, and Playwright flags it as soon as the bug is fixed, which is the reminder to remove the
annotation.

**Visual baselines are generated in CI, not on a laptop.** Font rendering differs between macOS,
Windows and Linux, so screenshots are compared inside the official Playwright Docker image. After an
intentional UI change, run the *Update visual baselines* workflow and it commits new images.

## Project structure

```
app/                     demo bank (Express API + static pages)
tests/
  fixtures/test.ts       custom fixtures: api, page objects, customer, signedIn
  pages/                 LoginPage, DashboardPage (+ TransferForm component)
  support/BankApi.ts     typed REST client used by API specs and for UI setup
  data/                  data-driven cases
  api/  ui/  a11y/  visual/
playwright.config.ts     projects per layer/browser, web server, reporters
.github/workflows/
  ci.yml                 lint -> regression | cross-browser | visual -> merged report -> GitHub Pages
  update-visual-baselines.yml
```

## CI pipeline

```mermaid
flowchart LR
  A[push / PR / weekday schedule] --> L[lint + tsc]
  A --> R[API + Chromium + a11y]
  A --> X[Firefox & WebKit smoke]
  A --> V[Visual - Playwright container]
  R & X & V --> M[merge blob reports]
  M --> P[GitHub Pages]
```

Each job uploads a blob report; the last job merges them into one HTML report with traces, screenshots
and videos for any failure. Retries are on in CI (1), and a test that passes on retry is reported as
**flaky**, not green.

## Adding a test

```ts
import { expect, test } from '../fixtures/test';

test('savings shows interest in history', async ({ signedIn, customer }) => {
  const [, savings] = customer.accounts;
  await signedIn.openAccount(savings.id);
  await expect(signedIn.transactions).toHaveCount(0);
});
```

## License

MIT
