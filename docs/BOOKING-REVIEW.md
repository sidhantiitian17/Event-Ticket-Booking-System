# Encore booking review

Codex reviewed [2349753](https://github.com/sidhantiitian17/Event-Ticket-Booking-System/tree/2349753404ab02b4f278a912726518687d84ad90). This document records an AI-assisted review, a regression test and local experiments. The proposed changes below are open. No independent human sign-off or production load test is claimed.

## The last seat and the lost response

Two buyers competing for one seat and one buyer retrying after a timeout need different guarantees.

| Scenario | Observed locally | Decision |
|---|---|---|
| Two writes start from one snapshot with one seat left | One 201, one 409, zero seats left. Only the winner appears alongside the setup receipt. | Keep version checks. On conflict, reload availability. |
| Same buyer sends the same one-ticket request twice with three seats available | Two 201 responses, different receipts and one seat left. The server cannot distinguish a retry from a second purchase. | High priority for unreliable connections. Give each purchase attempt a unique key. |
| Organizer replenishes available seats to 1,000,000 while tickets are outstanding | Cancelling one ticket restored availability to 1,000,001. A name-only edit submitted with that quantity returned 400. | Decide whether the cap covers all issued plus available seats. Preserve the buyer's right to cancel. |

The retry example simulates a lost response by sending the request again. It does not establish that the browser retries automatically. The cap is an application rule. Both observations used disposable local data.

**Recommended retry contract.** Generate one key per explicit purchase and reuse it after transport failure. Store the buyer, key, event, quantity, accepted price and receipt reference in the booking transaction. Enforce uniqueness on buyer plus key. For an identical replay, return the existing receipt before checking remaining stock. Reject changed input under the same key with 409. Give an intentional second purchase a fresh key. Test a lost response on the very last seat, two simultaneous submissions, two buyers sharing a key and replay after cancellation. Never reopen a cancelled booking.

## Architecture and database evidence

- [Booking transaction](../server/bookings.ts). SQLite takes the writer lock with `BEGIN IMMEDIATE` before reading availability. Updating seats and inserting the receipt commit together. An exception rolls both back. The receipt stores the total in integer paise. A later edit to the event changes joined display fields, while the paid total stays fixed.
- [Cloud handling](../server/cloud.ts) and [storage adapter](../api/index.ts). Each request has its own SQLite copy. Its lock only coordinates access to that copy. The adapter uses a conditional write against the previous ETag. The response waits for persistence. Whole-file writes also cause contention between unrelated events. For higher volume, measure write conflicts and p95 latency, then consider managed PostgreSQL with a conditional seat update and receipt insert in one transaction. This adds operational and migration work.
- [Catalog queries](../server/catalog.ts). Local SQLite query plans used the history index for buyer receipts and upcoming index for the date range. The confirmed-booking lookup by event scanned bookings. Measure removal latency on representative data before adding an index on (eventId, status). The index costs space and extra writes.
- [Checkout](../src/Modal.tsx). Polling is simple and can display stale stock. The API checks availability and the browser's submitted unit price at booking time. An API caller omitting expectedPrice accepts the current price. Faster updates alone cannot prevent duplicate retries.

## Security review

| Boundary | Existing control | Follow-up |
|---|---|---|
| [Sessions](../server/auth.ts) | Salted scrypt password hashes, random bearer tokens, server-side token digests and 24-hour expiry | [Sign out](../src/main.tsx) clears local state. Add revocation of the current session. Verify a second device remains signed in and define behavior if persistence fails. |
| [Google sign-in](../server/google.ts) | Signature, audience, issuer, expiry and verified email checks. Identity uses the provider subject. | Preserve the rule against automatically linking a matching password account. Keep simulated identity tests separate from live consent checks. |
| Booking ownership | Server derives the user and checks ownership, status and time before cancellation. Only admins can change inventory. | Keep role and ownership tests even when the UI hides unavailable actions. |
| Sign-in workload | Password hashing is synchronous and requests use storage snapshots. | Evaluate request throttling before public growth. Never log credentials or bearer tokens. |

## Reproduce and hand off

Run on Node 24 with disposable data.

```sh
npm ci
node --test --test-name-pattern='one snapshot' tests/cloud.test.ts
npm test
npm run build
npm run verify:browser
```

[The cloud test](../tests/cloud.test.ts) holds both readers until they have the same version. A disposable copy with the simulated store's version check removed returned two 201 responses and failed the assertion. This checks the application's response to a store conflict. The hosted adapter still needs an isolated integration test.

**Candidate exercise, open.** Choose the capacity rule and explain it. Write a failing API test for one outstanding ticket followed by replenishment and cancellation. Implement the smallest change covering both direct edits and add-seats. Demonstrate a full cancellation and successful subsequent edit. Record the actual author and assistance in the commits.

**Independent reviewer, open.** Reproduce the race and the retry with disposable data. Check the migration and cancellation behavior. Record the reviewed SHA, observations and decision. This document cannot substitute for original AI chat exports.
