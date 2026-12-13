# Encore verification report · 13 December 2026

Test environment: Linux x86-64, Node 24.24.0, SQLite files, Playwright 1.66.0. Reproduce from [the project instructions](../README.md#verify). Test data is disposable. Production users and bookings were not used.

| Command | Observed result |
|---|---|
| npm run lint | Biome error check and Prettier passed |
| npm test | 18 passed including the deployment contract, 0 failed, 0 skipped |
| npm run build | TypeScript and Vite passed. Lucide emitted a nonblocking module directive warning |
| npm run verify:browser | 19/19 on the deployment Chromium binary |
| ALL_BROWSERS=1 npm run e2e | Chromium 19/19, Firefox 19/19, WebKit 19/19 |
| node scripts/benchmark.ts | All search responses contained the expected two events |

## Deployment checks

The previous Vercel command ended after the production build. The regression test now simulates failures in each stage and checks that the shell returns an error without continuing. In a separate disposable copy, a deliberately incorrect assertion on the real login page caused the Chromium runner to exit with status 1. No failing probe is included in the release. The benchmark below predates the profile feature. The browser matrix includes the current checkout and profile.

## Acceptance and regression evidence

| Requirement | Test evidence |
|---|---|
| Registration, login and private access | api.test.ts rejects privilege escalation, duplicate email, bad passwords, missing or expired tokens and blank profile names |
| Organizer access and catalog | api.test.ts exercises create, edit, delete, add seats, invalid values, duplicate codes on insert and update, role denial and stale inventory |
| Discovery | Name, venue, category, inclusive IST dates, price, code, combined filters and empty results. Browser checks reset, stock and identifiers |
| Ticket rules | Two tickets at ₹19.95 give ₹39.90. Invalid counts leave stock unchanged. Two concurrent requests for one seat give one success and one conflict |
| Checkout changes | An independent purchase reduces stock to one and then zero. Confirmation stays disabled until replenishment. A price edit from ₹100 to ₹250 returns 409 for the old quote, followed by explicit acceptance and confirmation at ₹500 for two tickets. |
| Removal | Active tickets block removal. After the last cancellation the event disappears, receipts survive, the code remains unique and archived endpoints reject changes. |
| History and refunds of seats | Buyer isolation, preserved total after repricing, owner-only cancellation, returned stock, repeat cancellation, exact start rejection and storage reopen |
| Persistence | cloud.test.ts checks recovery across independent requests, failed reads and writes and safe errors with a test store |
| Identity | identity.test.ts uses locally generated RSA signatures and real verification code. Wrong key, audience, issuer, expiry, unverified email and empty subject are rejected. Browser credential delivery is simulated |
| Customer and admin | flows.spec.ts covers registration, search, booking, reload, cancellation, mobile event creation, replenishment, edits and deletion, sold-out state and sign-out |
| City selection | Account isolation, preference persistence and profile independence. Chromium checks Pune-first sorting, all six results, reset, reload, a simulated GPS position, denial, manual city entry, no local events and Skip after denial. |
| Profile | The initial opens a read-only dialog. Chromium checks buyer details after reload, long emails at 360px, preserved search, keyboard focus, admin accounts and a simulated Google session without a home city. The selected city matches the header after reload, switching and resetting to All cities. A different home city stays visible. |
| Mobile signup | At 360 × 740 the account switch stays visible through a delayed Google load. A reduced viewport simulates the keyboard. The registration submit button fits fully before scrolling. |
| Time boundary | Both open dialogs retained confirm controls before the fix. After advancing the browser clock across showtime both controls disappear. The event card disables booking, the featured action disappears and cancellation is withdrawn |
| Accessibility | Axe WCAG A/AA tags through 2.1 on login, registration, city picker, discovery, profile, checkout and booking history. No reported violations in these checks. Manual assistive technology review remains open |

The first combined run exposed shared test inventory. The second and third engines saw 81 and 80 seats instead of 82. Each browser now uses its own database and the accessibility journey cancels its reservation. All original stock assertions remain in place.

## Backend coverage

Node measures imported application modules. Bootstrap files server/index.ts and api/index.ts, the real Vercel storage adapter and React are outside this metric. The test command enforces 100% line coverage on the measured set.

```text
ℹ start of coverage report
ℹ -------------------------------------------------------------
ℹ file         | line % | branch % | funcs % | uncovered lines
ℹ -------------------------------------------------------------
ℹ server       |        |          |         |
ℹ  app.ts      | 100.00 |    80.00 |   87.50 |
ℹ  auth.ts     | 100.00 |    97.56 |  100.00 |
ℹ  bookings.ts | 100.00 |   100.00 |  100.00 |
ℹ  catalog.ts  | 100.00 |    98.00 |  100.00 |
ℹ  cloud.ts    | 100.00 |   100.00 |  100.00 |
ℹ  google.ts   | 100.00 |   100.00 |  100.00 |
ℹ  seed.ts     | 100.00 |   100.00 |  100.00 |
ℹ -------------------------------------------------------------
ℹ all files    | 100.00 |    96.15 |   97.83 |
ℹ -------------------------------------------------------------
ℹ end of coverage report
```

## Local search benchmark

Median of three alternating runs per revision. Each run warms up with 20 requests, then performs 240 authenticated searches per concurrency level against six events. CPU includes the client and server. Rates are requests per second, times are milliseconds.

| Concurrent requests | Baseline 6b167fa rate / p95 | Candidate rate / p50 / p95 | Candidate CPU |
|---:|---:|---:|---:|
| 1 | 1457 / 0.98 | 1416 / 0.64 / 1.04 | 282 |
| 8 | 1014 / 10.45 | 1450 / 5.09 / 8.78 | 217 |
| 24 | 1479 / 63.57 | 1610 / 8.13 / 52.55 | 198 |

Single-client throughput dipped slightly. Tail latency rises with concurrency. These small loopback samples do not establish production capacity or a statistically significant improvement. Cloud snapshot transfer, payment processing and real Google account consent were not exercised here.
