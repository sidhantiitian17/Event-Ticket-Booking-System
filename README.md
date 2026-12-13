# Encore

A full-stack event ticket booking kata by **Prashast Sidhant** with OpenAI Codex as AI co-author. Discover upcoming shows, reserve tickets, check the original amount, or cancel before showtime. Organizers can manage events and replenish seats.

![Discover events](docs/discover.jpg)

## Run locally

Use Node.js 24 LTS and npm. Express serves both the compiled React SPA and the API on the same origin. SQLite is bundled with Node. Run these commands from the project root in Bash.

```bash
npm ci
npm run build
read -rsp "New admin password (8–128 characters): " ADMIN_PASSWORD
echo
export ADMIN_PASSWORD
ADMIN_EMAIL=organizer@example.com DEMO=1 npm start
```

Open [localhost:3000](http://127.0.0.1:3000). Sign in with the organizer email and the password you entered or choose **Create account** for a standard buyer. Never commit credentials. The first launch creates encore.db. The optional DEMO=1 seeds six fictional events only for a new database. The admin bootstrap only inserts a new email and never promotes an existing account or resets its password. Use a fresh email. Restart with npm start to reuse stored data. Rebuild after UI changes.

PORT, HOST and DB_PATH override 3000, 127.0.0.1 and encore.db. For a separate clean demo point DB_PATH at a new file. Keep the database on persistent storage. A transient serverless filesystem will lose reservations.

## Verify

```bash
npm test
npm run build
npx playwright install chromium
npm run e2e
# Full local matrix and isolated performance check
npx playwright install --with-deps chromium firefox webkit
ALL_BROWSERS=1 npm run e2e
node scripts/benchmark.ts
```

The full matrix uses separate SQLite files on ports 4318–4320. npm test first checks lint and formatting and enforces the measured backend line coverage threshold.

Linux CI may need npx playwright install --with-deps chromium. To use a local executable set CHROMIUM to its path. The browser suite starts its own loopback server on port 4318 with a fresh test database. Stop any other service on that port. Test databases match test-*.db and are ignored. The API tests use temporary on-disk databases.

See [acceptance examples](ACCEPTANCE.md) and [test evidence](docs/TEST-REPORT.md).

## How it works

React, Tailwind CSS and Vite render the single page. Native dialogs keep keyboard focus inside confirmations. The Express router validates requests with Zod. SQLite stores normalized accounts, hashed sessions, events and bookings. Passwords use salted scrypt. Bearer tokens expire after 24 hours. Sign-out clears the browser session. Server-side revocation before expiry is a follow-up.

All routes below use the /api prefix. JSON errors include an error field. Except for auth, send Authorization with a Bearer token returned by registration or login.

| Method | Path | Contract |
|---|---|---|
| POST | /auth/register | email, password, optional name and city. Always registers a buyer |
| POST | /auth/login | email and password. Returns token, role and email |
| PUT | /me/discovery-city | Save a city for the current account. An empty string restores chronological order. |
| GET | /events | Upcoming shows, earliest first |
| GET | /events/search | Combine q, name, venue, category, from, to, minPrice, maxPrice |
| POST | /events | Admin creates an event |
| PUT | /events/:id | Admin replaces details. Send expectedSeats for stale edit detection |
| DELETE | /events/:id | Admin removes a show with no confirmed tickets |
| POST | /events/:id/add-seats | Admin supplies a positive integer seats |
| POST | /events/:id/book | Buyer supplies a positive integer tickets and optionally expectedPrice in INR per ticket |
| GET | /bookings/me | Own receipts, most recent first |
| POST | /bookings/:id/cancel | Owner only, once, before start |

Checkout refreshes stock every 10 seconds and on window focus. The browser sends the displayed unit price with the quantity. A mismatch returns 409 before stock changes. Review and accept the new price, then confirm the booking. If an event leaves the current search results, close checkout and search again.

Example event payload

```json
{"code":"STG-42","name":"Stage Door","venue":"Pune","category":"Theatre","date":"2035-02-14T19:30:00+05:30","price":499.50,"seats":120}
```

Send ISO timestamps with a timezone. Search dates are inclusive YYYY-MM-DD calendar days in India. Prices are INR. The API stores integer paise and calculates the booking total inside the same write transaction that decrements stock. No card processing or assigned seating is simulated.

A BEGIN IMMEDIATE transaction serializes competing writes before checking availability. Cancellation checks ownership, status and showtime inside the lock before restoring seats. Unique event codes are normalized to uppercase. Historical bookings retain original totals and refer to the current event details. Confirmed bookings block removal. After all cancellations, deletion archives the event and reserves its code so receipts remain accessible. Unbooked events are deleted. The authenticated listing excludes past events.

## Local discovery

On first sign-in, choose a suggested city, type one, or skip. The header selector remains available. The choice is separate from the home city on the profile and follows the account on subsequent logins. Skip and All cities both restore the usual date order. A failed save can be skipped for the current session.

Discover prioritizes matches without hiding other results. The organizer should enter venues as **Venue, City**. The last comma-separated field is matched case-insensitively with aliases for Bangalore, Gurgaon and New Delhi. This is city-based ordering, not distance sorting. Bookings and Manage retain their normal order.

Only **Use my current location** requests one browser position. A separately loaded index of Indian places suggests a name within about 30 km. The name can be corrected before saving. Only the confirmed city is sent to Encore. Denied permission and unavailable matches leave manual selection available.

<img src="docs/city.png" width="320" alt="Optional city selection with manual entry and location detection">

## Screens

These local demo captures use email authentication. The optional Google control appears when configured.

![Login](docs/login.jpg)
![Sign up](docs/signup.jpg)
![Venue and price filters](docs/filters.jpg)
![Quantity selection and total](docs/checkout.jpg)
![Booking history](docs/tickets.jpg)
<img src="docs/mobile.jpg" width="320" alt="Mobile organizer inventory">
<img src="docs/profile.png" width="320" alt="Mobile buyer profile with sample account data">

## My AI Usage

I used OpenAI Codex in ChatGPT to read the assessment, define the acceptance examples, write the API and browser tests, implement the application, inspect the screenshots and prepare the documentation. I specified the project, repository, design priorities, test-first workflow and attribution requirements. Codex generated substantial portions of both the tests and implementation, including the database transactions and React components. The workflow used XP Release and Frontend Design guidance.

AI accelerated the feedback cycle by running HTTP and browser scenarios against a real database. It also introduced a stale-edit risk in the initial form. A regression test showed that saving an old form restored a sold ticket. The fix compares expected and current inventory at write time. This illustrates why I need to check assumptions and understand the transaction boundaries before presenting the work. Automated checks do not replace my own review.

[Assessment conversation record](prompts/) is pending the original share link from the author.

I also used Codex to check the implementation against the assessment. A browser clock test exposed a gap that backend tests missed. During review, I learned why the UI needs a deadline independent of inventory polling and why multiple browser engines need separate test data.

## Credits

The optional lookup uses the [GeoNames Gazetteer](https://www.geonames.org/) via [cities.json](https://www.npmjs.com/package/cities.json) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The build selects Indian entries and keeps only names and numeric coordinates. Display suggestions normalize diacritics.

Photos are from Unsplash. The filenames in public preserve the original photo identifiers. Each source URL is https://images.unsplash.com/photo- followed by the file stem. Space Grotesk and Anton are distributed through Fontsource. Icons are from Lucide. Event details are fictional sample data.

## Architecture and review

```mermaid
flowchart LR
  UI[React SPA] --> API[Express]
  API --> Auth[Session and role checks]
  Auth --> Catalog[Event catalog]
  Auth --> Booking[Booking transactions]
  Catalog --> DB[(SQLite)]
  Booking --> DB
  DB -->|Cloud checkpoint| Blob[Private Vercel Blob]
```

[Design decisions and interview walkthrough](docs/REVIEW.md)

## Hosted assessment

[Open Encore](https://encore-tickets-ps.vercel.app) · [GitHub Actions](https://github.com/sidhantiitian17/Event-Ticket-Booking-System/actions)

Create a buyer account with test data. Events are fictional and no payments are taken. The organizer credentials are held privately in the production environment.

GitHub Actions runs the API tests, production build and Chromium journeys on pushes and pull requests. Vercel runs its own blocking checks on previews and production. After lint, formatting, Node tests and the production build, npm run verify:browser launches the pinned Linux Chromium binary against the compiled app and a disposable local SQLite database. A browser launch error or failed journey fails the build before promotion. This check runs independently of GitHub Actions. Firefox and WebKit remain part of the optional local matrix.

Vercel runs the Express API through api/index.ts on Node 24. Each request reads a private SQLite snapshot from Vercel Blob without CDN caching. Writes close the database to checkpoint the WAL and use the previous ETag as a precondition before acknowledging success. Concurrent updates may return a conflict. Refresh inventory before retrying. An unavailable store returns an error rather than a successful receipt. Preview and production use separate object names. Keep BLOB_READ_WRITE_TOKEN private and do not run untrusted previews with production credentials.

This whole-file strategy is intended for small assessment traffic. For high volume, move to a managed transactional database. Before schema changes back up the private object. This version adds an archived flag with a default of zero on first open. After the first archive, use only archive-aware builds for rollback. Older builds would list archived events again. On a failed release restore the last compatible Vercel deployment, check /api/health and verify a receipt before taking new bookings. Code rollback does not roll back stored data.

## Discovery and identity

The q query on GET /api/events/search matches a substring of name, venue, category or event code. Dedicated filters can be combined. Availability is refreshed periodically and the booking transaction checks it again. The number left after booking is a projection until confirmation.

Buyer signup requests full name and optional city. Older email-only registrations still work. Google Identity Services is optional. Create a Web application OAuth client, allow https://encore-tickets-ps.vercel.app as an authorized JavaScript origin and set GOOGLE_CLIENT_ID in Vercel production before redeploying. For local development allow http://127.0.0.1:3000 and set the variable before npm start. Do not add a client secret. No Google login control appears without a configured client ID. The backend checks Google's signature, issuer, audience, expiry and verified email. A matching password account requires password login. Automatic account linking is disabled.
