PUPSTER OCR STUDIO — VERSION 1.0.4
=================================

Pupster OCR Studio is free, open-source and completely local OCR software for
macOS. It extracts text, reconstructs tables, displays detected page cells and
creates selected output files without uploading the document.

VERSION 1.0.4 — RESPONSIVE DOCUMENT CONTROLS
------------------------------------------------

- Page navigation and zoom controls use a dedicated toolbar below the heading.
- At normal widths, all controls remain together on one row.
- At narrower widths, the toolbar wraps cleanly onto two rows instead of
  cutting off Fit width, 100%, zoom or Show/Hide grid.
- The approved workspace remains approximately 40% Document and 60%
  Extraction results.
- A lightweight first-page preview appears immediately after selection.
- Plain mouse-wheel or trackpad scrolling over the document zooms around the
  pointer. No Command key is required.
- Choose document and Finder Open With remain supported.
- Drag-and-drop is intentionally not included.

OCR OPTIONS
-----------

- Process all pages or ranges such as 1-5 or 1-3, 7, 10-12.
- English and English + Māori output profiles.
- Optional scan cleanup, blank-page removal and table detection.
- Optional Markdown, TXT, JSON, CSV and searchable-PDF files.
- CSV is disabled automatically when table detection is off.
- Remember these options stores settings locally only.

PRODUCT RULES
-------------

1. Selecting a document creates only a lightweight first-page screen preview.
2. Full selected-page rendering and OCR begin only after Process document.
3. Each full-quality selected page is rendered once for processing and review.
4. Every result for one upload remains in one document-named folder.
5. Processing remains local on the Mac.
6. There is no queue, live-log screen, folder browser, session history, cloud
   OCR, AI summary, CRM feature or accounting integration.

OUTPUT EXAMPLE
--------------

Desktop/Pupster OCR/
└── ANZ Statement February 2024/
    ├── ANZ Statement February 2024.pdf
    ├── ANZ Statement February 2024 - extracted text.txt
    ├── ANZ Statement February 2024 - document.md
    ├── ANZ Statement February 2024 - document.json
    ├── ANZ Statement February 2024 - searchable.pdf
    ├── ANZ Statement February 2024 - cells.csv
    ├── tables/
    ├── pages/
    ├── processing.log
    └── manifest.json

INSTALL / UPGRADE
-----------------

Existing installation:

    UPGRADE TO VERSION 1.0.4.command

Clean installation or repair:

    INSTALL OR REPAIR.command

Application:

    ~/Applications/Pupster OCR Studio.app

Managed runtime:

    ~/Library/Application Support/Pupster OCR Studio/runtime

OPEN-SOURCE LICENCE
-------------------

Pupster OCR Studio is released under AGPL-3.0-or-later. You may use, study,
modify and redistribute the source under the same licence terms. Copyright
remains with the project owner and contributors. See LICENSE.txt and
LICENCES.txt.
