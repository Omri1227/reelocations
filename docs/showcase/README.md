# Showcase assets

Visuals for the main README. None of these files exist yet; the README references them only in HTML comments until
they are added, so there are no broken images.

| File | Shows | Used in the README |
|---|---|---|
| `workflow.png` | The full flow in connected screenshots with arrows: Instagram Reel → Share Sheet → Reelocations Shortcut → Identified Place → Google Maps | Under *How it works* (the main visual) |
| `map-discovery.png` | The interactive map with saved places | Engineering highlights or a short *Product* section |
| `location-details.png` | A place card and its link to the original Reel | Same |
| `review-queue.png` | The Review Queue with alternative candidates | Next to highlight C (human-in-the-loop) |
| `demo.mp4` | A short demonstration video | Near the top, under the description |

Guidelines: PNG, width about 1600 px for `workflow.png` and about 1200 px for the others; synthetic or consented data
only (no personal Reels, account names or e-mail addresses).

## Adding the images

Replace the matching HTML comment in the README with, for example:

```html
<p align="center"><img src="docs/showcase/workflow.png" width="900" alt="Instagram Reel → Share Sheet → Reelocations Shortcut → Identified Place → Google Maps"></p>
```

## Adding the video

GitHub does not play a video that is only referenced by a relative path in a README; it shows a link instead. Two
options that work:

1. **Recommended — GitHub video attachment.** Edit `README.md` on github.com and drag `demo.mp4` (≤ 10 MB on free
   plans) into the editor. GitHub uploads it and inserts a `https://github.com/user-attachments/assets/…` URL; on its
   own line that URL renders as an inline player. Check the preview before committing.
2. **Clickable thumbnail.** Commit `demo.mp4` and a still frame (`demo-thumbnail.png`), then link the image to the file
   or to an external video page:
   `[![Reelocations demo](docs/showcase/demo-thumbnail.png)](docs/showcase/demo.mp4)`.
