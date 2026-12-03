# Privacy and security

Reelocations is self-hosted: each installation holds only its own users' data and its own provider credentials.
The details of accounts, roles and credentials are in [HOSTED.md](HOSTED.md#accounts-and-privacy).

## Accounts and access

- **Google Sign-In only.** The server verifies the Google-signed ID token (RS256 signature, audience = this
  installation's client ID). Passwords are never seen or stored.
- **Sessions and credentials are stored as hashes.** Session cookies are random 256-bit values (HttpOnly, Secure,
  SameSite=Lax); personal Shortcut links and desktop-publisher tokens are revocable from Setup, and pairing codes are
  single-use and expire after minutes.
- **Membership is checked on the server for every request**: each API call, screenshot, review action and live-update
  stream. Members delete only pins they added; owners manage the collection. Isolation, leaving and account deletion
  are covered by tests (`test/accounts.test.ts`, `test/hosted.test.ts`).
- **Leaving and deletion.** Leaving a collection ends access at once. Deleting an account removes the account, its
  sign-ins, links, stars and solely owned collections; places added to shared collections stay without the person's
  name.
- **Admin API** (`/api/admin/*`, backup and import) requires a separate server secret (`APP_TOKEN`) that the website
  never uses.

## Data handling

- Provider keys (Google Places, OpenAI) stay on the server.
- **Nearby** uses the phone's location only inside the page; it is never sent or stored.
- Only text and frames from the Reel and the user's own note and screenshot are sent to OpenAI, and only when the free
  methods are not enough (see [ALGORITHMS.md](ALGORITHMS.md#2-cost-ordered-evidence-extraction-srcpipelinets)).
- **Google Maps list session (beta).** The browser session is kept in the server's private storage
  (`/data/private/gmaps/`), never in Git or logs. When signing in through the server, what is typed travels over HTTPS
  into Google's own page and is not stored or logged; only a hash and a masked label of the account address are kept.
  Operator diagnostics list cookie names and expiry, never values.

## Repository hygiene

- Local data (`data/`), `.env`, Chrome profiles and personal evaluation data (`private/`) are git-ignored.
- Evaluation results that list a person's saved Reels stay in `private/`; the public research document describes
  failures without naming them.
- Every credential value in the documentation is a placeholder.

## Reporting a problem

Please open a GitHub issue without sensitive details, or contact the repository owner through GitHub, and allow time
for a fix before publishing.
