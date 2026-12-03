# Showcase assets

Real product captures used by the main README, with personal details redacted (contacts, Reel links and creator
handles, the owner's identity, and the user's location in Nearby). Do not replace them with unredacted originals.

| File | Shows | Where it is used |
|---|---|---|
| `workflow.png` | Annotated end-to-end workflow in 8 real screens: Instagram Reel → Share menu → Save Reel to Map → confirmation → new pin → place card → Google Maps | README, *How it works* |
| `demo.mp4` | Edited demo, 9:16, 1080 × 1920, 27.4 s | README, top (via `demo-thumbnail.png`) |
| `demo-thumbnail.png` | A still from `demo.mp4` (13 s) | README, link to the video |
| `product-features.png` | Gallery of the six feature screenshots below | README, *Product* |
| `global-collection.png` | World map and the collection by country | available for docs and posts |
| `country-map.png` | Country map and category filters | available for docs and posts |
| `nearby-discovery.png` | Places near the phone (location, place name and distance concealed) | available for docs and posts |
| `review-queue.png` | Candidate review and manual verification (Reel link concealed) | available for docs and posts |
| `location-details.png` | Place card linked to the original Reel | available for docs and posts |
| `google-maps-sync.png` | The saved *Reelocations* list in the Google Maps app (owner identity concealed) | available for docs and posts |

## How the video is shown

GitHub does not play a video referenced by a relative path inside a README, so the README shows a clickable still
(`demo-thumbnail.png`) that opens `demo.mp4` in GitHub's file viewer. The raw file is served as a download
(`application/octet-stream`), so the inline-player option below is the most reliable way to play it on GitHub.

To show an inline player on the README page itself instead: edit `README.md` on github.com, drag `demo.mp4` into
the editor (GitHub's attachment limit is 10 MB on free plans, so a re-encoded smaller copy may be needed), and keep the
`https://github.com/user-attachments/assets/…` line GitHub inserts on its own line.
