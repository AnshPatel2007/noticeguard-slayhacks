# Third-party notices

NoticeGuard's original code and documentation are licensed under the MIT License (see `LICENSE`). This file covers material from other parties. It was checked on 2026-12-11.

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

No fonts, images or other third-party assets are included. The app uses system fonts.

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

## Data and references

- **Synthetic notices and case records** (`data/`, `evals/`) were created for this project. Corpus v2 was written by isolated AI agents from the project's own specification; see `docs/EVALUATION.md`. Recorded AI replies in `evals/` are outputs of Google's Gemini API, generated for this project.
- **Policy references** (`policies/`) are citations, pinpoints and short paraphrases of public legal and agency texts, with links to the sources. They are not copies of those texts. The federal regulations are U.S. government works. For the status of each reference, see `docs/POLICY_SCOPE.md`.
