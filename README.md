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
| 3 | Reader | DNA → mRNA → codons → protein, one step per scroll. The spotlight follows the cursor. |
| 4 | Services (light) | 01 DNA · 02 RNA · 03 AI + clinicians. The helix turns from wireframe into voxels, then letters. |
| 5 | Transcription lab | Paste DNA and get the template strand, mRNA and a translation with the standard genetic code. |
| 6 | Panels | 10 test panels, one per scroll step, with a ring counter. "Show all" opens a filterable list. |
| 7 | Sample report | Illustrative findings with plain-language meaning and status. |
| 8 | Coming soon | Redacted "Live RNA" brief. Hover it to reveal. |
| 9 | Universe | A flash to white, then the first colour on the page: strands bloom and every T becomes U. |
| 10 | Facts + FAQ (light) | Count-up genome numbers and FAQ. |
| 11 | Contact | Waitlist form and a copy-email button. |

The ambient sound is generated with Web Audio. Toggle it from the nav or the bottom pill.

## Before going live

- **Waitlist form:** it only shows a success message and doesn't send data anywhere. Connect it to a real backend (`script.js`, look for "Waitlist").
- **Email:** `hello@healthscale.example` is a placeholder.
- **Content review:** have a clinician or genetic counsellor review the health copy and the sample report.
