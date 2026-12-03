# Algorithms and processing pipeline

How one shared Reel becomes zero or more map pins, and how uncertain results are handled. Everything here describes
the code as it is; file references are given for each part. Measured quality: [QUALITY-RESEARCH.md](QUALITY-RESEARCH.md).

## 1. Overview

```
Shortcut ──► intake (link + screenshot) ──► pipeline (cheapest evidence first)
                                              │  clues
                                              ▼
                               candidate search: OpenStreetMap, Google Places
                                              │  weighted score + decision rules
                                              ▼
                    confirmed pin │ approximate pin + review │ Review Queue only
                                              │
                    Google listing match ──► one pin per listing ──► Google Maps list queue
```

Processing runs inside the server process: a cycle starts on every share, on a timer, and after operator actions
(`src/server.ts`). Each Reel is retried with back-off when a provider is temporarily unavailable; a permanent failure
becomes a Review Queue entry rather than disappearing.

## 2. Cost-ordered evidence extraction (`src/pipeline.ts`)

Each stage runs only if the previous ones left the Reel unresolved (not every featured place found with confidence).

| Stage | What it reads | Cost |
|---|---|---|
| 1. Metadata | The user's note; the Reel caption via oEmbed, or (opt-in) the public Reel page in a headless browser — one attempt per Reel, retried after 7 days | free |
| 2. Text lookup | Clues extracted from the text (`src/extract/clues.ts`) are resolved against the maps | free (OSM), capped (Google Places) |
| 3. Local media | OCR of the screenshot and video frames (Tesseract, `src/media/ocr.ts`), frames via FFmpeg (`src/media/ffmpeg.ts`), speech via an optional local Whisper model (`src/media/transcribe.ts`) | free, local CPU |
| 4. Multimodal LLM | OpenAI receives the note, caption, timed OCR and speech text, and frames; returns structured place suggestions (`src/media/openai.ts`) | paid, budgeted |
| 5. Legacy vision | Optional Claude vision call, once per Reel, suggestions only | paid, budgeted, off unless configured |

Why not call the model every time: most Reels name the place in the caption, the note or on screen, and those are
settled by stages 1–3 at no cost. The model is reserved for Reels where text is missing or ambiguous.

Rules that keep repeated work free:

- **Cached readings.** OCR and transcription results are stored per media item; re-processing reuses them.
- **Evidence-based re-calls.** The AI input is hashed (texts + frame names + prompt version). The model is called
  again only when that hash changes, e.g. after a new screenshot arrives; otherwise the stored answer is replayed.
- **Explicit lists skip the model.** If the caption lists places (📍 lines, numbered lists) and at least two were
  found with at most one left open, the model is not asked: it cannot add to a name that only matches, say, a bus stop.

### Budget (`src/budget.ts`)

- A monthly ledger per provider and an overall application ceiling of **US$3/month** (`HARD_MONTHLY_CEILING_USD`).
- Before every paid call the **worst-case** cost (from the price table, estimated input tokens and the maximum output) is reserved;
  the provider's reported usage settles it afterwards. A failed call keeps its worst-case reservation.
- A model with no known price is never called. A daily call cap (default 30) limits bursts.
- When a cap is reached the Reel is not dropped: it waits and is retried the next day or month.

This is an application-level limit computed from the app's own price table and the provider's reported usage. It is
not a limit enforced by the provider; set a matching limit in the provider's billing settings as well.

## 3. Clue extraction (`src/extract/clues.ts`)

Text from every source becomes *clues*: a candidate place name, its kind (place, area, address, trail), an optional
area ("Kyoto"), a category hint, its sources, and whether it was explicit (📍 tag, numbered list, 【brackets】).
Extraction rejects text that looks like a name but is not one — prices and menu items, opening hours, feature
bullets, whole sentences after a pin emoji, an Instagram handle taken for an area — and treats street addresses and
cities as context. Each clue gets a role: *featured* (the subject), *listed* (one item of a list) or *vantage* (filmed
from); a place named only as a source ("selected from X market") is not pinned.

## 4. Candidate scoring (`src/resolve/resolver.ts`, `scoreCandidate`)

Each clue is searched in OpenStreetMap (Nominatim/Overpass) and, with a key, Google Places Text Search (asked in the
clue's own language). Every candidate gets:

```
score = 0.55 · nameSimilarity + 0.20 · context + 0.15 · category + 0.10 · corroboration
```

| Component | Range | Meaning |
|---|---|---|
| Name similarity | 0–1 | Best similarity between any of the clue's names (incl. aliases and the AI's local-script name) and any of the candidate's names. Normalization handles diacritics, scripts and transliteration synonyms (`src/util/text.ts`). |
| Geographic context | 0, 0.5, 1 | 1 inside the area the clue names (or the area established by other places in the Reel), 0 outside; 0.5 when no area is known. A clue's own area is a hard constraint. |
| Category | 0.15–1 | 1 for the hinted category, 0.6 for a compatible one, 0.4 for "other", 0.15 for a conflict; 0.5 without a hint. |
| Corroboration | 0–1 | Grows with independent non-vision sources (caption + OCR + speech) and with explicit tagging. |

## 5. Decision rules (`decide`)

The weighted score ranks candidates; the decision is made by explicit rules on top of it:

- **Same feature, not an ambiguity:** a waterfall and the reserve named after it, or OSM's and Google's copies of one
  mountain range, collapse to one candidate. A same-named place outside the Reel's area does not compete with one inside.
- **Exact name wins a close race** (score gap < 0.15), but never by leaving the Reel's area.
- **Rejected as a specific place:** a weak name match (< 0.8), a candidate outside the stated area, a public-transport
  stop (unless the clue is about transport), a whole district or town (unless it is an explicitly listed small settlement).
- **Ambiguity:** two candidates with similar scores (< 0.1 apart) and similar names more than 1.5 km apart. Within
  25 km (e.g. two branches) the better one is saved as **approximate** and asked about; farther apart → review only.
- **Medium band:** score 0.60–0.68 with the right name inside the area → **approximate** + review. Below 0.60 → review.
- **AI-only clues** are stricter: the model must have reported high or medium confidence, the map name similarity must
  be ≥ 0.8, the match must lie inside the stated area and in the country the model named, and must not be a whole area.
  Medium model confidence or partial name agreement (< 0.9) → approximate. A vision-only clue is never auto-saved.

### Uncertainty policy

| Outcome | When | What the user sees |
|---|---|---|
| **Confirmed** | All rules pass | A normal pin |
| **Approximate** | Right name and area, but a nearby alternative, a medium score, a partial AI match, or a listing in another script | A pin labelled *Approximate*, plus a Review Queue entry to confirm or replace it |
| **Review Queue** | No candidate passes | The candidates, each with a Google Maps link; *Replace* / *Add* / *None of these* |

Fallbacks when nothing on the map verifies a featured place: a street address read from the Reel is geocoded
(retrying without street-type words such as "Street" or "רחוב"), and otherwise the model's own coordinate estimate may
be saved, always labelled approximate with its radius, and only inside the country it named.

## 6. Google listing match and deduplication (`src/geo/googleMatch.ts`, `src/db.ts`)

Once a pin exists, a second matcher finds its exact Google listing (Place ID). A listing is accepted only when name,
place type and location agree, within a distance tolerance that is tight for confirmed points and wider for estimates
and large natural features. **Branch words** next to the place name in the Reel ("2nd Branch", "Ginza", "Shinjuku")
break ties between outlets of one chain. Anything less clear becomes a "Which Google Maps listing?" question.
One pin is kept per Google listing: a new result for an existing listing joins that pin, and duplicates are merged with
their Reel links (`mergeSameListing`).

## 7. Saving to Google Maps (`src/sync/savedList.ts`, `src/sync/savedListRunner.ts`)

There is no Google API for saved lists, so the server automates the Google Maps web UI with Playwright and Chromium.
This is beta and depends on Google's page structure and session policy.

1. **Eligibility:** confirmed (not approximate) pins with a Place ID, no open question, from Reels received after the
   collection first connected (a fixed cutoff, so old places are never bulk-saved).
2. **Queue:** one row per (destination, Place ID) — `pending` → `verified` | `failed` | `skipped` | `excluded`. Failed
   saves retry with exponential back-off (2, 4, 8 … hours, capped at 24 h), at most 5 attempts.
3. **Branch verification:** the listing is opened by Place ID and its place card is read; the name must not carry other
   branch words, and the street and house numbers must agree (postal codes ignored). A mismatch is held back and asked
   in the Review Queue.
4. **Save:** *Save → Reelocations*; a listing already in the list is left alone and a second list is never created.
5. **Session lifecycle:** sign-in happens in the server's own browser (driven from the user's phone); a periodic check
   opens the Save menu without saving; *needs sign-in* is set only when Google stays on a sign-in page twice; cookies
   are snapshotted after every run and on shutdown. Limits observed in practice: [HOSTED.md](HOSTED.md#google-maps-list-beta).

## 8. Evaluation harness (`scripts/eval-quality.ts`)

The harness copies a database, wipes all derived results (places, links, decisions) but keeps inputs and paid answers,
replays the real pipeline with cached OSM/Google/AI responses, and scores the output against hand labels. Method,
metrics, splits and results: [QUALITY-RESEARCH.md](QUALITY-RESEARCH.md).
