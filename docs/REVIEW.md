# Encore engineering walkthrough

## How to demonstrate the assessment

1. Start a new demo database using the README. Sign in as organizer, create a show with three seats, then try creating a duplicate code in lowercase. Expect a conflict.
2. In a separate browser session register a buyer. Search by venue, choose a date and price range, book two tickets and reload My bookings. One seat remains.
3. Change the ticket price as organizer. The buyer's paid total stays unchanged. Cancel as the buyer before showtime and check that three seats are available again.
4. Demonstrate the showtime tests with `npm run e2e -- -g showtime`. They advance the client clock. The API tests independently check the exact server boundary.
5. Add seats and delete a separate unbooked event. Try removing a show with a confirmed booking. Expect a conflict. Cancel the last ticket and remove the show. Verify that search excludes it and My bookings still shows the cancelled receipt.
6. Open checkout in one window and change the price in another. Confirm the old quote before the next refresh. Check that stock is unchanged, then accept the new price and confirm.

## Decisions to discuss

- **Why opaque sessions?** The API issues random expiring tokens and stores their digests. Each protected request looks up the session. Registration cannot set an administrator role. Clearing browser storage signs out locally. A copied token remains valid until expiry.
- **Why transactions?** BEGIN IMMEDIATE takes the SQLite writer lock before reading stock. Decrement and receipt insertion commit together. Cancellation checks ownership, status and time before restoring seats. Money is stored in integer paise. Cloud requests use separate snapshots, so an additional conditional write guards against incompatible versions.
- **Why two clocks?** The UI schedules the next showtime and rechecks when the tab becomes visible. Inventory polling handles other customers. Timer throttling and device clock differences are possible, so the API makes the final decision.
- **What did the tests change?** A failing example showed the checkout and cancellation confirmations outliving the event. Keeping these tests separate from mocked Google credential delivery distinguishes time rules from sign-in behavior.
- **How are changes isolated?** Authentication, event queries and transactions have separate modules. Event cards and receipt lists share formatting helpers. The verifier receives a key resolver, allowing real signature checks with disposable keys. The storage contract has only read and conditional write operations. The catalog adds a default-zero archived column to existing databases. Archived events remain available to receipt queries only.

## Review and remaining operational risks

Development used small test-first increments, a shared inventory vocabulary and automated checks. The author reported the mobile issue and requested the audit. AI performed the implementation and automated review. No independent human pairing or acceptance review is claimed.

The benchmark and failure tests are recorded in [the report](TEST-REPORT.md). Before high-volume use, replace whole-file persistence with managed transactional storage and test concurrent writes under representative load. Before broader public operation add rate limiting, token revocation, backup drills and monitoring. These tasks are unassigned. Retain the last known-good deployment for rollback. Never replace the live database to roll back a UI change.
