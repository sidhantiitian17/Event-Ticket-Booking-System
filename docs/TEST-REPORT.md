# Local test report

Environment: Node 24.24.0, Linux x86-64, SQLite on disk, Playwright 1.66.0 and headless Chromium. No skipped cases. TypeScript and Vite build passed. Vite reported a non-fatal use-client directive warning in Lucide.

## API and coverage

Captured from npm test. Coverage applies to imported API modules only. It excludes the startup script and SPA.

```text
✔ registration cannot grant admin, login issues bearer token (254.884539ms)
✔ admin catalog, unique codes, stock and combined search (61.085498ms)
✔ last seat race, immutable price, owner-only single cancellation and time limits (148.417763ms)
✔ stale admin edits cannot undo a reservation, inventory survives reopening (46.222613ms)
✔ explicitly reject invalid prices, timestamps and seat counts (49.066594ms)
ℹ tests 5
ℹ suites 0
ℹ pass 5
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1023.690962
ℹ start of coverage report
ℹ -------------------------------------------------------------
ℹ file         | line % | branch % | funcs % | uncovered lines
ℹ -------------------------------------------------------------
ℹ server       |        |          |         | 
ℹ  app.ts      |  98.00 |    93.10 |   90.00 | 94-95
ℹ  bookings.ts | 100.00 |   100.00 |  100.00 | 
ℹ  catalog.ts  | 100.00 |    97.78 |  100.00 | 
ℹ -------------------------------------------------------------
ℹ all files    |  99.30 |    96.88 |   96.30 | 
ℹ -------------------------------------------------------------
ℹ end of coverage report

```

## Chromium journeys

```text
  ✓  1 e2e/flows.spec.ts:12:1 › register, filter, reserve two tickets, reload and cancel (1.6s)
  ✓  2 e2e/flows.spec.ts:26:1 › mobile admin manages inventory (1.6s)
  ✓  3 e2e/flows.spec.ts:56:1 › sold out shows stay disabled and venue filters can be reset (873ms)

  3 passed (5.3s)
```

## Evidence and boundaries

| Acceptance | Initial failure | Final evidence |
|---|---|---|
| 1 | Missing authentication returned 404 | Registration, role isolation, login and expiry assertions pass |
| 2 | Event creation returned 404 | Duplicate code, edit, date and price filters, seat addition and deletion pass |
| 3–4 | Ticket endpoint returned 404 | Two parallel requests for one seat produce one success. Original totals, cancellation and rollback rules pass |
| 5 | Missing registration and login controls timed out | Desktop customer and mobile admin journeys pass |
| Inventory regression | Stale update returned 200 | Guarded update returns 409. Another database connection reads the correct stock |

Local verification only. The parallel test uses one server process. No production load, recovery drill, cross-browser matrix or human acceptance review was performed. Synchronous scrypt and SQLite target a small single-host assessment. Before public operation add rate limiting, asynchronous password work, backups and monitoring. Periodic UI refresh is advisory. The API enforces booking time and availability.
