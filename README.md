# HealthScale

A black-and-white, scroll-driven one-page site for a DNA & RNA health brand. Its cinematic structure was inspired by doomscalise.com, and it is translated into biology. Plain HTML, CSS and JavaScript (canvas 2D). No build step and no libraries.

## Run it

```powershell
python -m http.server 5173
```

Then open http://localhost:5173.

## The scroll story

| # | Scene | What happens |
|---|---|---|
| 1 | Journey | A WebGL cell under a phase-contrast microscope sits beside the headline while a particle DNA strand spirals into its nucleus (the cursor pushes the strand and lights the cell). Scrolling dives through the nucleus into chromatin, which condenses into a chromosome and unwinds into a double helix. A HUD shows field of view (30 µm → 3.4 nm) and zoom; without WebGL a 2D fallback draws the cell. |
| 2 | Approach | The paragraph lights up word by word. |
| 3 | Reader | A WebGL microscope eyepiece: a nine-blade iris whose light follows the cursor (and wanders when idle) opens as you scroll, zooms into the specimen, then hands over to DNA → mRNA → codons → protein, one step per scroll. |
| 4 | Services (light) | 01 DNA · 02 RNA · 03 AI + clinicians. One voxel helix drawn three ways: a pencil sketch with a slow boil, lit 3D cubes, then letters. Each state holds, then eases to the next; hovering a row shows that state. |
| 5 | Transcription lab | Paste DNA and get the template strand, mRNA and a translation with the standard genetic code. |
| 6 | Panels | A WebGL reel. It opens on all 10 panels as film-negative slices around a nanopore; then each panel is a printed figure plate (ideogram, expression heatmap, viral genome maps, circular genome, karyotype) drawn in code. The outgoing plate crumples and is pulled through the pore; the next unwinds out. Film grain, a blurred "room" from the plate, and a slight tilt toward the cursor. Titles decode through A/C/G/T/U. "Show all" opens a filterable list. Falls back to a plain 2D plate without WebGL. |
| 7 | Sample report | Illustrative findings with plain-language meaning and status. |
| 8 | Coming soon | The title decodes as it scrolls in; redacted "Live RNA" brief, hover it to reveal. |
| 9 | Universe | A flash to white, then the first colour on the page: strands bloom and every T becomes U. |
| 10 | Promises (light) | A nucleus drawn in ink. Three promises light up word by word, and words already read spiral into the nucleus. |
| 11 | Facts + FAQ (light) | Count-up genome numbers and FAQ. |
| 12 | Contact | Waitlist form and a copy-email button. |

The ambient sound is generated with Web Audio. Toggle it from the nav or the bottom pill.

## Before going live

- **Waitlist form:** it only shows a success message and doesn't send data anywhere. Connect it to a real backend (`script.js`, look for "Waitlist").
- **Email:** `hello@healthscale.example` is a placeholder.
- **Content review:** have a clinician or genetic counsellor review the health copy and the sample report.
- **Promises:** the three promises (plain language, data never sold and deletable, counsellor review) are draft copy. Only publish them once the business actually commits to them.

## Figure plates

The panel plates are drawn on a canvas at load, not images. Gene positions on the ideograms are approximate (GRCh38 cytobands, rounded) and every plate is marked "Illustrative figure · not a result". The heatmap values are made up for illustration.

## Interaction details

- Nav and footer links decode through A/C/G/T/U on hover; buttons fill from where the pointer enters and pull gently toward it.
- Sound is generated live: each scene has its own voice (a drone that opens as you dive, a glass chord, a high shimmer for the colours, an open fifth near the end), cross-faded by scroll. The sound pill appears after the first scroll and again as the colours begin, only while sound is off.
- `index.html` loads `styles.css` and `script.js` with a `?v=` query; bump it on each release so visitors don't get stale files.
