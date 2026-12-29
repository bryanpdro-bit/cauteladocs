# CautelaDocs

**Redact the copy, not just the appearance.** — **Oculta datos de verdad, no solo visualmente.**

CautelaDocs v0.1.0 is an experimental **offline desktop tool** for Windows, macOS and Linux. It rebuilds PDFs from newly rendered, masked images, instead of leaving the original text or objects beneath a black rectangle.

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
