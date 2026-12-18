# Testing the school app

## Run everything (one command)

```bash
cd web
npm run test:all
```

This (about 10-20 minutes the first time, because it builds the app):

1. copies `data/school.db` to `tests/.tmp/test.db` (your real database is never touched; its checksum is checked before and after),
2. type-checks the app and the test code, builds the app, starts it on port **3100** with the temp database,
3. runs unit + API + security + coverage-gate tests (Vitest) and the browser tests (Playwright, your installed Chrome),
4. runs a quick load test (20 / 100 / 200 simultaneous users),
5. removes the temp data and writes the report.

**Open the report:** `tests/reports/latest/index.html` (also `TEST-REPORT.md` to paste into a chat or issue, and
`results.json`). The top of the report says **PASS** or **FAIL**, and "since previous run" lists new failures and fixes.

### Options

| Command | What it does |
|---|---|
| `npm run test:all` | everything |
| `npm run test:quick` | everything except the load test and PDF tests |
| `npm run test:unit` | only the fast unit tests (no server needed) |
| `npm run test:api` | only API + security tests (reuses the last build) |
| `npm run test:fields` | only the field coverage gate |
| `npm run test:e2e` | only the browser tests (reuses the last build) |
| `node scripts/test-all.mjs --grep API-EXM` | only tests whose title contains the text (any test ID works) |
| `... --skip-build` | reuse the existing `.next` build (only if the source has not changed) |
| `... --no-static` | skip the TypeScript stages (faster re-runs) |
| `... --headed` | show the browser |
| `... --keep` | keep the temp database for debugging |

## What is tested

| Layer | Folder | IDs |
|---|---|---|
| Unit (grades, fees, report card data, amount in words, DB wrapper) | `tests/unit` | `UT-*` |
| API: every route and HTTP method, with the database checked | `tests/api` | `API-*` |
| Security findings | `tests/api/security.test.ts` | `API-SEC-*` |
| Coverage gates: every API route and every form field must have a test | `tests/api/coverage.test.ts`, `tests/fields/coverage.test.ts` | `COV-*` |
| Field matrix: every field of every form, found on the live page | `tests/e2e/fields.spec.ts`, `tests/fields/*` | `FLD-*` |
| Screens: logins, navigation, students, exams (oral + written) | `tests/e2e/*.spec.ts` | `E2E-*` |

## Reading results

* **PASS / FAIL** = unexpected failures. A failing test that is **not** tagged `@finding` is a regression: fix it.
* **Known findings** = tests tagged `@finding @sev:...` describe how the app *should* behave and fail today (for example
  "creating a student without logging in must be refused"). They are listed with severity in the report and do **not**
  turn the run red. When a finding is fixed, its test starts passing and moves to **Resolved**.

## Adding tests

* **A new API route** - the coverage gate fails until a test calls it (`get("/api/...")`, `post(...)`, ...).
* **A new form field** - in a file that already has a driver, the crawler tests it automatically. A new source file
  with fields must be added to a driver in `tests/fields/forms.ts` (or waived there with a reason).
* **A new screen flow** - add a spec in `tests/e2e/`, use `trackIssues(page)` to fail on JavaScript errors / server
  errors, and check the database with `one(...)` / `count(...)` from `tests/helpers/db.ts`.

Everything the tests create is named `ZZ_TEST...`. The tests run against a temp database, never the real one.
