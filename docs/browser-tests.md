# Browser end-to-end tests

The Playwright Chromium suite uses the real Vite UI and Nest API. It covers
sign-in, account verification, password recovery, nurse appointments and patient
search, visit documentation and prescription dispensing, evidence submission,
clearance approval, role restrictions, and authenticated file transfers.

## Run locally

Use Node.js 22+ and a local MySQL server. The MySQL test account needs to be
able to create and drop disposable databases. The app's development database
is not used: the runner replaces the database name in `TEST_DATABASE_URL` with
a unique `clinicka_browser_*_test` name and applies the Prisma migrations there.

```powershell
npm ci
npm run prisma:generate
npx playwright install chromium
$env:TEST_DATABASE_URL = 'mysql://root:password@127.0.0.1:3306/clinicka_test'
npm run test:browser
```

Ports `4173` (frontend) and `3301` (API) must be free. Existing servers are
never reused. Pass Playwright options after `--`, such as
`npm run test:browser -- e2e/auth.spec.ts --headed`. On Linux CI, browser
system dependencies are installed with `npx playwright install --with-deps chromium`.

The suite uses synthetic accounts and clinic data. Files and captured
verification messages live in a temporary directory, removed with the test
database when the run finishes. No real email is sent. The public forgot-password
flow currently directs users to the clinic administrator; the suite also tests
the supported recovery path separately.

Failed runs retain screenshots and traces under `test-results/`. To inspect a
trace, use `npx playwright show-trace <path-to-trace.zip>`.
