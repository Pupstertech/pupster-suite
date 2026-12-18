# Pupster POS

A local point of sale app within Pupster Suite. It starts with an empty catalogue and blank business details, using standard blue, white and grey controls with green payment actions and red delete actions.

Open **Products → Add product** to add names, categories, prices, unique SKUs/barcodes and optional choices. Categories are created by typing their names. Products can be edited or deleted. CSV import accepts `name,category,sku,price`; name and price are required. A matching SKU updates an existing product; products without a SKU are appended. Product choices are included in full JSON backups, not the four-column CSV export.

In **New sale**, search or scan a SKU with a keyboard-style barcode reader and press Enter. Products keep their prices when added to a ticket, so subsequent catalogue edits do not alter an open order or historical receipt. Use Details for order names, notes, discounts or discarding a ticket. Hold saves orders in Open tickets. Confirm saves the ticket and offers an order docket through the system print dialog. Table numbers are optional and configured in Settings, starting at zero.

Cash checkout calculates change and saves the receipt. **External card** records a payment already approved on a separate terminal and requires the cashier to confirm approval. This version does not send card transactions, refunds, cash drawer commands or direct kitchen print jobs. Physical printers and payment hardware have not been tested here.

The initial currency is NZD and included tax is 15%, inherited from the project context. Set the correct currency, tax rate, label and registration number for your business in Settings. Use a tax rate of 0 if tax is not charged. Existing tickets retain their tax rate; paid receipts retain the business details and currency used at checkout.

## Build and open on a Mac

The complete suite's `python3 build.py` builds Pupster POS automatically with the Apple Swift compiler and includes **Apps/Pupster POS.app** beside the other apps. It requires macOS 11 or later and Apple Command Line Tools, already used for the suite's native builds. It adds no Java, server or browser dependency. `python3 build.py --only pupster-pos --skip-preflight` is available for a developer-only POS build, which does not create a complete suite installer.

The launcher remains native Rust. POS opens in its own local macOS window and uses WebKit supplied by macOS. No network requests, remote database or original shop setup are used.

## Data and backups

The Mac app saves products, open tickets, settings and sales atomically in `~/Library/Application Support/Pupster POS/Pupster-POS.json`. Its previous saved copy is `Pupster-POS.previous.json`. Data lives outside the app bundle, survives suite updates and is not written into the downloaded DMG. Settings includes Export backup, Restore backup and Show data folder. A corrupt file is preserved and does not silently reset the catalogue. Use the recovery screen with a known backup if needed.

The app checks data revisions to reject an outdated window's writes. Keep only one POS window open. The local data limit is 16 MB. Export regular backups to another location; the previous saved copy is not a substitute for an independent backup. This edition is intended for one computer, with no multi-till synchronisation or staff permissions.

For a portable browser edition on Windows, Linux or macOS, open `web/index.html`. It stores data in that browser profile; export a backup before clearing browser data, moving the folder or changing browsers. Browser file-storage support varies; a storage failure is shown rather than reported as saved. The native suite bundle currently packages POS for Mac. A Windows or Linux native POS build is not supplied.

## Verification

Run `node --test tests/model.test.js` for data and checkout checks, and `python3 tests/packaging_test.py` for mocked packaging checks. Browser workflow checks are in `tests/browser.test.cjs` and require Playwright plus a Chromium install; these are development tools only. Native macOS compilation and hardware checks require a Mac. The supplied shop installers were inspected as reference and were not executed. No shop products, staff accounts, merchant settings or recovered records ship with this app.
