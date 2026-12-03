# Showcase assets

Real product captures used by the main README, with personal details redacted (contacts, Reel links and creator
handles, the owner's identity, and the user's location in Nearby). Do not replace them with unredacted originals.

| File | Shows | Where it is used |
|---|---|---|
| `workflow.png` | Annotated end-to-end workflow in 8 real screens: Instagram Reel → Share menu → Save Reel to Map → confirmation → new pin → place card → Google Maps | README, *How it works* |
| `demo.gif` | Animated preview of the demo, 300 px wide, 10 fps, sped up 1.6× (3 MB) | README, top: plays on the page |
| `demo.mp4` | Full demo, 9:16, 720 × 1280, 27.4 s, H.264 (1.2 MB; re-encoded from the 1080 × 1920 original) | Linked under the GIF |
| `product-features.png` | Gallery of the six feature screenshots below | README, *Product* |
| `global-collection.png` | World map and the collection by country | available for docs and posts |
| `country-map.png` | Country map and category filters | available for docs and posts |
| `nearby-discovery.png` | Places near the phone (location, place name and distance concealed) | available for docs and posts |
| `review-queue.png` | Candidate review and manual verification (Reel link concealed) | available for docs and posts |
| `location-details.png` | Place card linked to the original Reel | available for docs and posts |
| `google-maps-sync.png` | The saved *Reelocations* list in the Google Maps app (owner identity concealed) | available for docs and posts |

## How the video is shown

GitHub does not play a video referenced by a relative path inside a README, and serves a repository video as a
download. The README therefore shows `demo.gif`, which plays on the page itself, and links the compressed
`demo.mp4` for the full-speed version.

Optional, for a real video player on the README page: edit `README.md` on github.com, drag `demo.mp4` (1.2 MB, well
under GitHub's 10 MB attachment limit) into the editor, and keep the `https://github.com/user-attachments/assets/…`
line GitHub inserts on its own line, in place of the GIF.

To regenerate both files from the original (`ffmpeg`):

```bash
ffmpeg -i demo-original.mp4 -vf "setpts=PTS/1.6,fps=10,scale=320:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" demo.gif
ffmpeg -i demo-original.mp4 -vf scale=720:-2 -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart -an demo.mp4
```
