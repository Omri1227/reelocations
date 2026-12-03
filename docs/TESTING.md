# Testing

## Automated tests

```bash
npm ci
npm run typecheck   # tsc, type checking only (Node runs the TypeScript sources)
npm test            # 115 tests with the Node.js test runner, fully offline
```

No network, accounts or API keys are needed: OpenStreetMap answers are recorded fixtures, and Google sign-in, My Maps
and the Google Maps list are fakes. The same type check and tests run on every push and pull request
(`.github/workflows/ci.yml`).

| Suite | Covers |
|---|---|
| `test/unit.test.ts` | name similarity, scoring and decision rules, clue extraction, share parsing, address lookup |
| `test/scenarios.test.ts` | the pipeline end to end on realistic Reels (single place, montage, rural, AI fallback, budget cap) |
| `test/e2e.test.ts` | named venues and trails, ambiguous landscapes, unavailable media, multiple places, repeated shares without duplicates |
| `test/google.test.ts`, `test/caption-list.test.ts` | Google Places candidates and types, captions from the public page, multi-place caption lists |
| `test/hosted.test.ts` | the hosted server: intake, places API, caching, migration import, one pin per listing |
| `test/accounts.test.ts` | sign-in, collections, invitations, isolation, leaving, account deletion |
| `test/aiusage.test.ts` | AI allowance: monthly cap, prepaid balance, exhausted credit |
| `test/grouped.test.ts` | My Maps grouping with a fake My Maps |
| `test/gmaps-list.test.ts`, `test/gmaps-session.test.ts` | the Google Maps list queue, branch check, back-off and session handling |
| `test/regressions.test.ts` | one test per bug found in review |

## Result quality

`npm run eval:quality -- --only fixtures` scores the written captions in `test/eval/` with the real pipeline. The full
evaluation on real Reels needs a copy of a live database and labels that are kept private. Method and results:
[QUALITY-RESEARCH.md](QUALITY-RESEARCH.md).

## Other checks

- Browser checks in Chrome's iPhone emulation, against a **local copy** of a database:
  `node scripts/local-ui-server.ts <copy>/reel-maps.sqlite 18791`, then `scripts/verify-ui.ts` and
  `scripts/verify-features.ts`.
- Re-processing existing pins with new rules: `node scripts/reprocess-dryrun.ts --db <copy>` lists proposed changes
  (dry run; nothing is changed).
- `npm run smoke`: the original desktop-only pipeline end to end (Apps Script emulator, offline).
- What has been verified on a real iPhone, in My Maps and in the Google Maps app:
  [HOSTED.md](HOSTED.md#what-is-verified-where).
