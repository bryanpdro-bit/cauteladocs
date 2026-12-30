# CautelaDocs

**Redact the copy, not just the appearance.** — **Oculta datos de verdad, no solo visualmente.**

CautelaDocs v0.1.0 introduced an experimental **offline desktop tool** for Windows, macOS and Linux. It rebuilds PDFs from newly rendered, masked images, instead of leaving the original text or objects beneath a black rectangle.

## Quick start / Inicio rápido

Install Python 3.11+ with Tkinter, then:

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python cauteladocs.py
```

On Linux, Tkinter may require your OS package manager (e.g. python3-tk). Dependencies are PyMuPDF (AGPL) and Pillow; no files are uploaded. Install dependencies only from their official packaging channels.

1. Click **Abrir** and choose a PDF, PNG, JPG or single-frame WebP.
2. Draw opaque rectangles over private regions. In PDFs, you can also search a literal term in selectable text on the current page. Check every match visually.
3. Review every page and mark it reviewed.
4. Export a separate PDF or a PNG (single page only). Reopen the actual output and inspect it before sharing.

## How it works

- Page images are rendered locally. Solid, opaque pixels replace masked regions, including edges.
- PDF export creates an entirely new PDF with one image per page. Original text, links, attachments, document metadata, forms and object history are not copied.
- The exporter checks output structure before moving it into the chosen output path.
- PNG export writes a new RGB image. The original source is never overwritten.
- Search is limited to selectable PDF text; image-only pages and photographs require manual masking. No OCR or automatic PII discovery yet.

**Trade-off:** a rebuilt PDF loses its selectable text, accessibility structure, forms, links, digital signatures and original vector quality. Output quality depends on rendering resolution. Visible unmasked data remains visible (including identifiers in pictures or QR codes). Structural checks cannot detect private content you missed visually. This is not an audited anonymization or compliance product. Run untrusted PDF/image parsers in a sandbox, keep dependencies updated and avoid uploading private documents to issue trackers.

Limits: 100 MiB inputs; 100 PDF pages; 25 million pixels per image. PDF output supports 144 or 200 DPI subject to bounded rendering.

## Español

CautelaDocs censura archivos de forma local, sin cuentas ni nube. En vez de conservar una capa encima del texto, exporta una copia rasterizada; el texto que había debajo de las zonas seleccionadas ya no se incluye como texto del PDF. La interfaz está en español. Revisa visualmente todas las páginas y abre la copia final antes de compartirla.

## Test

```bash
python -m unittest -v
```

Synthetic fixtures check pixel replacement, missing selectable text, attachment and metadata removal, source protection, and invalid rectangle handling.

## Roadmap

- OCR on-device, optional labeled PII suggestions, batch workflow.
- Multi-language UI, accessible keyboard editing, native Android version.
- Wider PDF fixtures, performance and security review.

See [SECURITY.md](SECURITY.md). Contributions with fictitious test files are welcome. Licensed under AGPL-3.0; see [LICENSE](LICENSE).

## Browser edition / Versión web (v0.2.0)

[Open CautelaDocs in your browser](https://bryanpdro-bit.github.io/cauteladocs/). Select a PDF, PNG, JPG, or WebP, mask the sensitive areas visually, mark each page reviewed, and export a fresh image-only PDF or single-page PNG. No Python or account is required for the hosted version. Rendering and export run on the device. The page retrieves its own static scripts, PDF.js worker, fonts, and decoding assets from the same origin; the app does not send the selected document or its text to a server.

The browser edition has a 40 MiB input limit, 60 PDF pages, 16 million pixels per page and a cumulative 160 million rendered pixels during PDF export. Animated/special image formats should not be used (the browser may render only the first frame). No OCR, private-data auto-detection, password-protected PDFs, or preservation of selectable text, links, forms or signatures. Review for rendering accuracy and unmasked visible information before sharing. JPEG encoding of freshly rendered/masked pixels is used for PDF export; use PNG for a lossless one-page copy. File contents may still be accessible to a compromised browser or OS.

Local build: install Node 22.13+, then run `npm install --omit=optional --ignore-scripts`, `npm test`, and `npm run build`. Serve `dist/` locally with a static HTTP server, e.g. `python -m http.server 8000 --bind 127.0.0.1 --directory dist`. The static deployment bundles the pinned PDF.js (Apache-2.0) and associated resource files without external CDNs. Its LICENSE is shipped with the bundle. GitHub Actions deploys the result to Pages. The desktop edition is unchanged.

En español: selecciona un PDF o imagen, dibuja rectángulos, revisa las páginas y exporta. Todo el procesamiento se realiza en el dispositivo. Reabre y comprueba la copia antes de compartirla.

For branch-based Pages hosting, the repository also includes the generated PDF.js distribution in `web/vendor/` (see its bundled license and notices). The build command regenerates these resources from the pinned dependency; the CMaps and standard fonts are packed into two local modules and loaded on demand. The same browser UI is available at the root and under `/web/` on branch-based hosting.
