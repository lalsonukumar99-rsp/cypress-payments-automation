# Cypress Payments Automation Framework (JavaScript)

[![Cypress Tests](https://github.com/lalsonukumar99-rsp/cypress-payments-automation/actions/workflows/cypress.yml/badge.svg)](https://github.com/lalsonukumar99-rsp/cypress-payments-automation/actions/workflows/cypress.yml)

A **Cypress + JavaScript** framework that tests an **ACH (US bank) payments application** at three layers: **UI, REST API and database (SQL)**. The demo app is included in the repo, so the full suite runs anywhere with one command. No external environment is needed.

> The app under test (`app/`) is a small Express + SQLite service that models real ACH rules: ABA routing-number checksum, account masking, per-payment and daily limits, weekend settlement, duplicate detection, idempotency keys, a payment state machine and NACHA return codes (R01/R03).

## What this project demonstrates

| Skill | Where |
|---|---|
| **Framework from scratch**: Mocha/Chai, Page Object Model, custom commands | `cypress/support/` |
| **Separate suites**: smoke, regression, integration, API | `cypress/e2e/<suite>/` |
| **Tagging** with `@cypress/grep` (`@smoke`, `@regression`, `@integration`, `@api`, `@critical`) | every spec |
| **Fast login** with `cy.session()` + API login | `cy.loginByApi()` |
| **API testing** with `cy.request()`: auth, CRUD, 4xx handling, authorization, idempotency | `cypress/e2e/api/` |
| **JSON schema / contract validation** with AJV | `fixtures/schemas.json` |
| **SQL data validation**: a `cy.task` queries SQLite to check stored data | `cy.queryDb()` |
| **Security checks**: full account number never stored or returned in plain text | integration suite |
| **Data-driven tests** from fixtures (invalid routing/account numbers, amount rules, boundaries) | `cypress/fixtures/` |
| **Network control**: `cy.intercept()` for waits and stubbing | `PaymentPage`, `HistoryPage` |
| **Reporting**: Mochawesome HTML with embedded screenshots | `cypress/reports/` |
| **CI/CD**: GitHub Actions (suite × browser matrix), Jenkins, Azure DevOps | root |

## Test coverage

| Suite | Scenarios |
|---|---|
| **Smoke** | Login/logout, protected-route redirect, end-to-end ACH payment from creation to history |
| **Regression** | Login validation · payee CRUD and masking · ABA checksum and account rules · amount rules and boundaries ($0.01 / $9,999.99 / $10,000) · past dates · weekend → Monday settlement · duplicate warning + override · daily limit · history filter, cancel and totals |
| **Integration** | UI action → API response → **DB row** (amount in cents, status, trace number) · audit trail · secure storage · batch processing with **R01/R03 returns** · UI totals match DB `SUM()` |
| **API** | Auth (200/400/401, logout invalidation) · payee/payment contracts · idempotent retries · state machine (409) · cross-user access (404) · status filtering |

## Project structure

```
├── app/                         # demo ACH payments app (Express + SQLite)
│   ├── src/server.js  ach.js  db.js
│   └── public/                  # UI (login, payees, pay, history)
├── cypress/
│   ├── e2e/
│   │   ├── smoke/  regression/  integration/  api/
│   ├── fixtures/                # payees, payments, JSON schemas
│   └── support/
│       ├── commands.js          # getByCy, loginByApi, api, createPayeeApi, queryDb, resetDb
│       ├── pages/               # Page Objects
│       └── utils.js             # date & money helpers
├── cypress.config.js            # reporter, grep, DB task
├── .github/workflows/cypress.yml
├── Jenkinsfile
└── azure-pipelines.yml
```

## Run it

Requires Node.js 22+ (the app uses the built-in `node:sqlite`).

```bash
git clone https://github.com/lalsonukumar99-rsp/cypress-payments-automation.git
cd cypress-payments-automation
npm install

npm test                  # starts the app, runs every suite
npm run test:smoke        # smoke only
npm run test:regression
npm run test:integration
npm run test:api
npm run test:firefox

# interactive
npm run start:app         # http://localhost:3000  (user: ach.tester / Passw0rd!)
npm run cy:open
```

Run by tag: `TAGS=@critical npm run cy:tag`

## Example: verifying a UI payment in the database

```js
paymentPage.visit()
  .makePayment({ payee: 'Metro Water Utility (****4321)', amount: '310.45', effectiveDate: date })
  .then(({ response }) => {
    cy.queryDb('SELECT amount_cents, status FROM payments WHERE id = ?', [response.body.id])
      .its('0').should('deep.include', { amount_cents: 31045, status: 'PENDING' });
  });
```

## Author

**Sonu Kumar**, Senior QA Automation Engineer / SDET (Payments, Banking & Finance)
[LinkedIn](https://linkedin.com/in/sonu-kumar-qa-automation) · [GitHub](https://github.com/lalsonukumar99-rsp)
