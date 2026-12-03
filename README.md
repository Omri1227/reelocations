# Reelocations

**From Instagram Reels to Google Maps — Intelligent Location Discovery**

[![CI](https://github.com/Omri1227/reelocations/actions/workflows/ci.yml/badge.svg)](https://github.com/Omri1227/reelocations/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A524-339933)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Reelocations turns a shared Instagram Reel into a verified place on a map. It extracts location evidence from the
Reel's text, screenshot and speech, resolves it to the exact place (down to the branch of a chain) against
OpenStreetMap and Google Places, and saves it to the user's own map and, when verified, to a list in Google Maps.

<p align="center">
  <a href="docs/showcase/demo.mp4"><img src="docs/showcase/demo-thumbnail.png" width="220" alt="Demo video: sharing a Reel and finding the place on the map and in Google Maps"></a><br>
  <a href="docs/showcase/demo.mp4"><b>▶ Watch the 27-second demo</b></a>
</p>

## How it works

1. **Share** an Instagram Reel through the *Save Reel to Map* iOS Shortcut (Reel link + screenshot).
2. **Extract** location evidence: caption, on-screen text (OCR), speech, and, only if needed, a multimodal LLM.
3. **Resolve and verify** the exact place against OpenStreetMap and Google Places, with a confidence decision.
4. **Save** the pin to the user's map; a verified Google listing is also saved to a Google Maps list.

<p align="center"><img src="docs/showcase/workflow.png" width="900" alt="Workflow: Instagram Reel → Share menu → Save Reel to Map Shortcut → confirmation → the new pin on the Reelocations map → place card → the place in Google Maps"></p>

## Key results

Measured on **37 labelled real Reels containing 47 required places**. The set includes the development data used for
tuning, so these are **not blind-test numbers**. Its 10-Reel holdout, fixed before tuning, scored 80.0 % exact accuracy
blind (86.7 % after two later general fixes). Method, holdout and limitations:
[docs/QUALITY-RESEARCH.md](docs/QUALITY-RESEARCH.md).

| Metric | Baseline | Final |
|---|---:|---:|
| Exact place and branch accuracy | 76.6 % | **95.7 %** |
| Automatically saved pin precision | 83.0 % | **97.9 %** |
| Findable Reels resolved without review | 35.3 % | **85.3 %** |

- **115 automated tests**, fully offline, run in CI on every push.
- **US$3/month AI ceiling** enforced in the application: every paid call reserves its worst-case cost first.
- **Reproducible evaluation**: the harness replays the real pipeline on cached OSM/Google/AI responses at no cost.

## Engineering highlights

**A. Cost-aware multimodal pipeline.** Most Reels are settled by free signals, so a paid model on every Reel is
wasted money. Each Reel escalates only while it is unresolved: public metadata and caption → local OCR of the
screenshot (Tesseract) → speech recognition when video is available (optional local Whisper) → a multimodal OpenAI
call. Readings are cached; the AI is called again only when the evidence changes (a hash of its inputs); a monthly
ledger with worst-case reservations and a daily call cap keeps spend bounded.
([`src/pipeline.ts`](src/pipeline.ts), [`src/budget.ts`](src/budget.ts), [`src/media/`](src/media))

**B. Geospatial entity resolution.** Every clue is scored against map candidates with a weighted function —
**name similarity 55 %**, **geographic context 20 %**, **category match 15 %**, **evidence corroboration 10 %** —
followed by decision rules: the area stated in the Reel is a hard constraint, same-named candidates far apart are an
ambiguity, a mountain mapped by both OSM and Google is one feature, and a transport stop or a whole district is not
accepted as a specific place. Names are normalized across scripts and transliterations. A second matcher picks the exact Google
listing, using branch words ("2nd Branch", "Ginza") to tell outlets of one chain apart, and one pin is kept per listing.
([`src/resolve/resolver.ts`](src/resolve/resolver.ts), [`src/geo/googleMatch.ts`](src/geo/googleMatch.ts))

**C. AI verification and human-in-the-loop.** An LLM suggestion is evidence, not a fact: it is saved only when
OpenStreetMap or Google Places confirms the name inside the country and area it claimed. Every place gets one of three
outcomes, so uncertainty is visible instead of silent:
- **Confirmed** — a strong, unambiguous match.
- **Approximate** — right name and area but not certain; saved, labelled, and kept in the Review Queue.
- **Review Queue** — no reliable match; the user chooses among candidates with Google Maps links.

**D. Browser automation and integrations (beta).** Google offers no API for saved lists, so the server drives the
Google Maps web UI in headless Chromium (Playwright): open the listing by Place ID, verify the branch from the place
card's name and address, then *Save*. Saves run from a queue with exponential back-off, once per listing, with a
session check and an in-app sign-in flow. This depends on Google's web interface and is **experimental**; it is not an
official Google integration. Other integrations: iOS Shortcuts, Google Places, OpenStreetMap (Nominatim, Overpass),
OpenAI API. ([`src/sync/savedList.ts`](src/sync/savedList.ts), [`src/sync/savedListRunner.ts`](src/sync/savedListRunner.ts))

**E. Experimental evaluation.** Quality changes are measured, not asserted: hand-labelled real Reels plus written
fixtures, a baseline run, a holdout split fixed by hash before tuning, failures classified by pipeline stage, and
iterative fixes accepted only if they do not trade coverage for accuracy. Each bug found becomes a regression test.
([`scripts/eval-quality.ts`](scripts/eval-quality.ts), [docs/QUALITY-RESEARCH.md](docs/QUALITY-RESEARCH.md))

## Product

<p align="center"><img src="docs/showcase/product-features.png" width="820" alt="Product features: global collection by country, country map with category filters, Nearby discovery, Review Queue with candidates, place details, and the saved list in Google Maps"></p>

Places grouped by country with category and cuisine filters, **Nearby** discovery, the **Review Queue** for uncertain
matches, place cards linked to the original Reel, and the saved list in the Google Maps app. Screenshots are real
captures with personal details redacted.

## Architecture

![Architecture: iPhone Shortcut → one Node.js service (intake, pipeline, SQLite, web app and APIs) → web app, Google Maps list, optional desktop My Maps publisher](docs/architecture.svg)

A single Node.js service (one process) hosts everything:

- **Intake** — the iOS Shortcut posts the Reel link and screenshot to a personal, revocable intake URL.
- **Pipeline and resolution** — a background cycle inside the same process (timer- and share-triggered) runs the
  multimodal pipeline and entity resolution against OpenStreetMap, Google Places and OpenAI.
- **Persistence** — SQLite (`node:sqlite`) and media files on one volume.
- **Web app** — a framework-free single-page map with Google Sign-In, shared collections, Review Queue and live
  updates over Server-Sent Events.
- **Google Maps sync** — the headless-Chromium publisher described above; an optional desktop publisher writes Google
  My Maps.

Full description with every credential and data flow: [PDF](docs/reelocations-architecture.pdf) ·
[HTML source](docs/architecture.html) · [SVG](docs/architecture.svg).

## Technology

| Layer | Technologies |
|---|---|
| Backend | TypeScript, Node.js 24 (runs TypeScript directly, no build step) |
| Persistence | SQLite (`node:sqlite`) |
| AI and media | OpenAI API, Tesseract OCR (`tesseract.js`), FFmpeg, optional local Whisper (`@huggingface/transformers`) |
| Geospatial | Google Places API, OpenStreetMap (Nominatim, Overpass) |
| Automation | Playwright, Chromium, iOS Shortcuts |
| Infrastructure | Docker, Railway, GitHub Actions |
| Testing | Node.js test runner (`node:test`) |

## Quick start

Requires Node.js 24 or later. No accounts, API keys or network access to paid services.

```bash
npm ci
npm test          # 115 offline tests (recorded map responses, fake Google sign-in and Google Maps)
npm run demo      # server with synthetic data; open the printed http://127.0.0.1:8090/auth/dev?t=… link
```

Full installation, configuration and deployment: [docs/SETUP.md](docs/SETUP.md).

## Documentation

| Topic | Where |
|---|---|
| System architecture | [Architecture PDF](docs/reelocations-architecture.pdf), [docs/architecture.html](docs/architecture.html) |
| Algorithms and processing pipeline | [docs/ALGORITHMS.md](docs/ALGORITHMS.md) |
| Research and evaluation | [docs/QUALITY-RESEARCH.md](docs/QUALITY-RESEARCH.md) |
| Installation and configuration | [docs/SETUP.md](docs/SETUP.md) |
| Deployment and operations | [docs/HOSTED.md](docs/HOSTED.md) |
| Privacy and security | [docs/SECURITY.md](docs/SECURITY.md) |
| Testing | [docs/TESTING.md](docs/TESTING.md) |
| Design decisions and history | [ROADMAP.md](ROADMAP.md), [docs/legacy-apps-script.md](docs/legacy-apps-script.md) |

## License

[MIT](LICENSE)
