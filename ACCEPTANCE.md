# Encore · acceptance examples

Author: Prashast Sidhant · AI collaborator: OpenAI Codex

1. A visitor registers, signs in and receives a token. Anonymous access fails. Registration cannot grant admin rights.
2. An admin creates events. Duplicate codes on create or edit fail. Users see future shows and combine name, venue, category, date and price filters.
3. Two users race for the final ticket. Only one succeeds. Zero, fractions, overbooking and past events leave stock unchanged. The booking retains its original total.
4. Only the owner can cancel before showtime. Exactly one cancellation replenishes inventory. Administrators can add seats and manage listings.
5. A mobile or desktop user can complete the same flows in a React and Tailwind SPA. Sold-out and started shows cannot be booked.

Use a file-backed SQLite database and a TypeScript Express API. No payments or assigned seating required.
