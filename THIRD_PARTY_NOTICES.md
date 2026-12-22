# Third-party notices

NoticeGuard's original code and documentation are licensed under the MIT License (see `LICENSE`). This file covers material from other parties. It was checked on 2026-12-11 and updated on 2026-12-14 for the rebuilt app in `web/`.

## Code included in this repository

**shadcn/ui components** (`frontend/src/components/ui/*`) were generated with the shadcn/ui CLI and may have been modified.

> MIT License
>
> Copyright (c) 2023 shadcn
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

The earlier app in `frontend/` includes no fonts, images or other third-party assets; it uses system fonts.

**Atkinson Hyperlegible Next** (`web/src/app/fonts/atkinson-hyperlegible-next-latin.woff2`), the rebuilt app's font, is by the Braille Institute of America. It is licensed under the SIL Open Font License 1.1, whose full text is included beside the font as `web/src/app/fonts/OFL.txt`. The file is the Latin subset published in the `@fontsource-variable/atkinson-hyperlegible-next` package.

**Federal regulation text** (`web/src/engine/rules/ecfr/*.txt`) is copied from the eCFR (Title 7 Part 273; Title 42 Parts 431 and 435), so the rights the app shows can be checked word for word. Federal regulations are U.S. government works and are not subject to copyright in the United States. The retrieval dates are in `web/src/engine/rules/ecfr/manifest.json`.

## Dependencies: installed by package managers, not included here

Dependencies are not part of this repository. `pip` and `npm` install them from `backend/requirements.txt` and `frontend/package-lock.json`, and each keeps its own license.

- **Backend (54 Python distributions):**
  - Almost all are MIT, BSD or Apache-2.0.
  - One is MPL-2.0. Its file-level copyleft applies only if its files are modified and redistributed.
  - No GPL, AGPL or unknown licenses were found.
- **Frontend (633 npm packages, including development tools):**
  - Almost all are MIT, ISC, BSD or Apache-2.0.
  - The exceptions:
    - **LGPL-3.0-or-later:** the optional native image libraries of `sharp` (`@img/sharp-*`), which Next.js uses for image handling.
    - **MPL-2.0:** 13 packages.
    - **CC-BY-4.0:** one browser-compatibility data package.
  - None of these files are included in this repository.
- **Rebuilt app (`web/`):**
  - Runtime dependencies: Next.js, React, lucide-react and zod (MIT or ISC), and tesseract.js, tesseract.js-core and pdfjs-dist (Apache-2.0).
  - The OCR language models come from `@tesseract.js-data/eng` and `/spa`. The npm packages are MIT; the models were trained by the Tesseract OCR project and are distributed under Apache-2.0.
  - The build copies the OCR engine, the language models and the pdf.js worker into the deployed site (`web/public/vendor/`, not committed), so the site redistributes them. `web/scripts/vendor-assets.mjs` copies each package's own license file beside them.

## Data and references

- **Synthetic notices and case records** (`data/`, `evals/`) were created for this project. Corpus v2 was written by isolated AI agents from the project's own specification; see `docs/EVALUATION.md`. Recorded AI replies in `evals/` are outputs of Google's Gemini API, generated for this project.
- **Policy references** (`policies/`) are citations, pinpoints and short paraphrases of public legal and agency texts, with links to the sources. They are not copies of those texts. The federal regulations are U.S. government works. For the status of each reference, see `docs/POLICY_SCOPE.md`.
