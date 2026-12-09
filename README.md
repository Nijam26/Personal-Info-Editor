# Personal Info Editor

A local-first personal record. Enter your details once, copy any field with one click, and export a bio-data sheet, a CV, or a plain information sheet for other forms. Photographs and signatures can be cropped, resized, and cleaned up in the page.

There is no server, no account, and no network request. The page is a folder of HTML, CSS and JavaScript; all personal data lives in your own browser, and every backup or document is saved to your own computer.

## Open it

1. Double-click **`Start Editor.cmd`**. It starts a small local server on `127.0.0.1:8791` and opens the editor in your browser. Keep the minimised server window open while you work; close it when you are done.
2. Or open **`index.html`** directly. This works, but some browsers restrict storage for `file://` pages. The launcher avoids that.

No installation, no build step, no internet connection.

## What it does

- **One record, many sections** — identity, contact, photograph and signature, education, employment, family, other details, and custom fields. Each section is a numbered sheet in a continuous record.
- **Copy any value** — the clipboard button on every field, plus *Copy section* and *Copy everything*. Values are copied as plain text, ready for another form.
- **Bangla and English** — every field has a Bangla label, and Bangla values are stored, printed and exported as real Unicode.
- **Photograph** — upload, pan, zoom, rotate, choose a passport/square/portrait/wide frame, set the output width, and save a JPEG.
- **Signature** — upload a scan or photo, automatic white-paper trim, crop, threshold-based background removal to transparent PNG, and a resizable output.
- **Search** — <kbd>Ctrl</kbd>+<kbd>K</kbd> filters the record by label or value as you type.
- **Autosave** — every keystroke is written to local storage, with a status dot and a timestamp. <kbd>Ctrl</kbd>+<kbd>S</kbd> forces a save.
- **Restore** — open a JSON backup and replace the current record.
- **Multiple entries** — education, employment and custom fields are ordered lists you can add to, move and remove (with undo on removal).

## Appearance

The palette button in the top bar opens **Colours & type**:

- Four presets — **Paper** (the default warm stock), **Sepia**, **Night** and **Slate**.
- Custom **background**, **page**, **text** and **accent** colours, each with a colour picker and a hex field. The rest of the palette — rules, muted text, hover and focus states, accent tints and button text — is derived from those four so contrast stays sane.
- **Editorial** or **Plain** headings: serif section titles, or the same sans face as the body.
- A live preview, a contrast readout, and a one-click fix when text and page are too close in tone.
- **Reset to Paper** returns to the original design.

The theme changes this screen only. Exported PDF, Word and text documents are always black on white. The choice is stored in this browser and travels inside a JSON backup, so restoring a backup also restores its colours. Badly formed colour values fall back to the defaults instead of breaking the page.

## Documents

Export opens from the top-right button. Pick a template, headings in English or Bangla, and whether to include the photograph.

| Template | Contents |
| --- | --- |
| **Bio-data** | Personal and contact details, family, education, experience, signature image and date line |
| **Curriculum vitae** | Summary, experience, education, skills and languages, headed by your contact line |
| **Information sheet** | Every saved field in grouped tables — built for copying into other applications |

The bio-data sheet places the saved signature above the signature line when one exists.

Formats:

- **PDF / Print** — lays the document out for A4 and opens the browser print dialog. Choose **Save as PDF**, and turn off **Headers and footers** for a clean page. The PDF is produced by the browser, so Bangla conjuncts and vowel signs are shaped by your system's own font engine. That is deliberate: a JavaScript PDF writer would break Bangla text.
- **Word `.docx`** — generated in the page as a real WordprocessingML package, including the photograph and signature. Bangla stays as editable text; Word uses Georgia for Latin and Nirmala UI for Bangla, with fallback.
- **Text `.txt`** — a clean label/value sheet for pasting into web forms.
- **Backup `.json`** — the complete record, including images. This is the only copy that survives clearing browser data.

## Where your data lives

The working copy is saved in **IndexedDB** in this browser (falling back to localStorage, then memory). Nothing is uploaded. The rail shows which storage is in use.

Important: a browser is not a backup. Clearing site data, a privacy cleaner, or a new browser profile removes the working copy. Use **Export → Backup .json** regularly and keep the file somewhere safe. Restore it on this or another computer with **Restore**.

Open the editor the same way each time. `http://127.0.0.1:8791` (the launcher) and `file:///…/index.html` are different browser origins with separate storage, so a record saved in one is not visible in the other. A JSON backup moves the record between them.

The app never asks for a login because there is nothing to log in to. If you need the record protected on a shared computer, keep it on a removable drive or use your operating system's encrypted storage; a browser-side password would only give a false sense of security.

## Keyboard

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> | Save now |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> | Search |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>E</kbd> | Open export |
| <kbd>Esc</kbd> | Close a dialog |

## Files

```
index.html                 page shell and dialogs
Start Editor.cmd           optional local-server launcher (Windows)
assets/css/app.css         the interface design system
assets/css/print.css       A4 document and print rules
assets/js/util.js          small helpers (copy, download, files, dates)
assets/js/schema.js        field definitions, Bangla labels, record shape
assets/js/store.js         IndexedDB / localStorage / memory persistence
assets/js/ui.js            rendering, search, copy, dialogs, toasts
assets/js/images.js        cropper, rotation, output sizing, background removal
assets/js/docs.js          document model, print HTML, plain text
assets/js/docx.js          WordprocessingML writer and ZIP packer
assets/js/theme.js         appearance presets, custom colours, contrast checks
assets/js/app.js           boot, autosave, import/export wiring
tools/                     optional checks (not needed to use the editor)
```

## Notes on the implementation

The plan suggested Bootstrap, Cropper.js, jsPDF and a DOCX library. The app is built without any of them, for reasons that matter to this particular job:

- **Zero dependencies, fully offline.** Every asset is in this folder. Nothing is fetched at runtime, so the editor works from a USB stick, a locked-down machine, or with no network at all. There is no CDN to fail or to leak a request to.
- **PDF through the browser.** Bangla is a complex script. jsPDF embeds a font but does not do OpenType shaping, so conjuncts and vowel signs come out broken. The print dialog produces a PDF with correct typography and no 400 KB font payload.
- **A purpose-built cropper.** The photograph and signature workflows need specific things (passport framing, signature paper removal, transparent PNG) that a general cropper does not provide out of the box; a focused canvas tool is smaller and behaves exactly as the fields need.
- **A small DOCX writer.** WordprocessingML is a handful of XML parts in a ZIP. Writing them directly avoids a large library and keeps the output editable in Word, LibreOffice and Google Docs.
- **A hand-written interface.** The stock framework look was the fastest route to generic software. The design here is a paper ledger: warm stock, hairline rules, one ink accent, serif headings, monospaced labels. It is meant to feel like a record, not a dashboard.

Everything still follows the plan's architecture: no backend, browser-only processing, IndexedDB for the working copy, a JSON backup for permanence, and files saved straight to the computer.

## Checks

The logic and the Word output can be tested without a browser:

```bat
node tools/test-model.js
node tools/check-ids.js
node tools/test-docx.js
python tools/check-docx.py
```

`test-model.js` checks record normalization, all templates in both languages, escaping, image embedding and filenames. `check-ids.js` makes sure every element the scripts look for exists in `index.html`. `test-docx.js` writes sample documents to `tools/out/`; `check-docx.py` opens them with python-docx, verifies the ZIP and lists the tables and inline images.

`tools/browser-check.js` drives a local Chrome over the DevTools protocol for screenshots and interaction checks. It needs Chrome installed and permission to launch it; it is optional.

## Limits

- One record per browser profile. Use separate backups (or separate browser profiles) for other people.
- No sync, no accounts, no sharing — by design.
- The PDF is produced through the print dialog rather than a silent download; that is the trade-off for correct Bangla.
- Word documents use Georgia and Nirmala UI. If a computer lacks a Bangla font, Word will substitute one.
- Very large images are capped at 2400 px on the long edge before cropping to keep the page responsive.
