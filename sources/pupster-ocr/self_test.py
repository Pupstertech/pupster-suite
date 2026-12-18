from __future__ import annotations

import json
import shutil
import sys
import tempfile
from pathlib import Path

import fitz

from app import APP_TITLE, DEFAULT_SPLITTER_RATIO, PupsterOcrApp
from processor import (
    ProcessingCancelled,
    ProcessingOptions,
    _build_converter,
    parse_page_selection,
    prepare_document_for_ocr,
    process_document,
)


def fail(message: str) -> None:
    raise RuntimeError(message)


def main() -> None:
    root = Path(__file__).resolve().parent
    sample = root / "sample-statement.png"
    if not sample.exists():
        fail(f"Missing self-test document: {sample}")

    print("1/7 Checking Version 1.0.4 usability controls…", flush=True)
    if not APP_TITLE.endswith("Version 1.0.4"):
        fail(f"Version test failed: {APP_TITLE}")
    required_methods = (
        "_handle_external_paths",
        "_load_source_preview",
        "fit_width",
        "zoom_actual",
        "_restore_splitter_position",
        "_save_preferences",
        "_layout_document_toolbar",
    )
    missing = [name for name in required_methods if not hasattr(PupsterOcrApp, name)]
    if missing:
        fail(f"Usability test failed: missing {', '.join(missing)}")
    if abs(DEFAULT_SPLITTER_RATIO - 0.40) > 1e-6:
        fail("Default splitter constant test failed.")
    if PupsterOcrApp._validated_splitter_ratio(0.40) != 0.40:
        fail("Splitter preference test failed.")
    if PupsterOcrApp._external_path("file:///tmp/test%20document.pdf") != Path("/tmp/test document.pdf"):
        fail("Finder path decoding test failed.")

    # Create the real window. Version 1.0.1 did not test this startup path.
    smoke_app = PupsterOcrApp()
    smoke_app.update_idletasks()
    smoke_app._load_document_path(sample, source="self-test")
    smoke_app.update_idletasks()
    if not smoke_app.preview_page_paths or smoke_app._page_original is None:
        fail("Source-preview test failed: choosing a document did not show its first page.")
    # A previous installation may legitimately contain a remembered splitter
    # position. The clean installer must validate the application without
    # rejecting that user preference; the 40/60 default is checked above.
    if not 0.35 <= smoke_app._splitter_ratio <= 0.75:
        fail("Workspace layout preference is outside the supported range.")
    smoke_app._layout_document_toolbar(type("Event", (), {"width": 420})())
    if smoke_app._document_toolbar_wrapped is not True:
        fail("Responsive-toolbar test failed: narrow controls did not wrap.")
    smoke_app._layout_document_toolbar(type("Event", (), {"width": 1400})())
    if smoke_app._document_toolbar_wrapped is not False:
        fail("Responsive-toolbar test failed: wide controls did not return to one row.")
    smoke_app.destroy()

    print("2/7 Checking page-range controls and one-pass page preparation…", flush=True)
    if parse_page_selection("1-3, 5", 6) != [1, 2, 3, 5]:
        fail("Page-range test failed.")
    try:
        parse_page_selection("8", 2)
    except ValueError:
        pass
    else:
        fail("Page-range test failed: an out-of-range page was accepted.")

    with tempfile.TemporaryDirectory(prefix="pupster-prepare-test-") as preview_temp:
        progress = []
        working, pages, sizes, mapping, summary = prepare_document_for_ocr(
            sample,
            Path(preview_temp),
            ProcessingOptions(),
            progress_callback=lambda percent, stage, detail, job: progress.append(
                (percent, stage, detail)
            ),
        )
        if not working.exists() or len(pages) != 1 or 1 not in sizes:
            fail("Page-preparation test failed: expected one rendered page and a working PDF.")
        if mapping != [1] or summary.get("kept_pages") != 1:
            fail("Page-preparation test failed: source-page mapping is incorrect.")
        if not progress or progress[-1][0] != 100:
            fail("Page-preparation test failed: progress did not reach 100%.")
        with fitz.open(working) as document:
            if document.page_count != 1:
                fail("Page-preparation test failed: the working PDF has the wrong page count.")

    print("3/7 Checking cooperative cancellation…", flush=True)
    with tempfile.TemporaryDirectory(prefix="pupster-cancel-test-") as cancel_temp:
        try:
            prepare_document_for_ocr(
                sample,
                Path(cancel_temp),
                ProcessingOptions(),
                cancel_check=lambda: True,
            )
        except ProcessingCancelled:
            pass
        else:
            fail("Cancellation test failed: page preparation ignored the cancellation request.")

    print("4/7 Constructing the released Docling/RapidOCR pipeline…", flush=True)
    _build_converter(ProcessingOptions())

    print("5/7 Running real local OCR, table extraction and selected outputs…", flush=True)
    with tempfile.TemporaryDirectory(prefix="pupster-end-to-end-test-") as work_temp:
        copied_sample = Path(work_temp) / sample.name
        shutil.copy2(sample, copied_sample)
        progress_events = []
        options = ProcessingOptions(
            page_selection="All",
            extract_tables=True,
            scan_cleanup=True,
            remove_blank_pages=False,
            ocr_language="English + Māori",
            export_markdown=True,
            export_text=True,
            export_json=True,
            export_csv=True,
            export_searchable_pdf=True,
        )
        result = process_document(
            copied_sample,
            options=options,
            log_callback=lambda message: print(message, flush=True),
            progress_callback=lambda percent, stage, detail, job: progress_events.append(
                (percent, stage, detail)
            ),
            output_root=Path(work_temp) / "Pupster OCR Test Output",
        )

        if not progress_events or progress_events[-1][0] != 100:
            fail("Progress test failed: processing did not report 100% completion.")
        if any(
            later[0] < earlier[0]
            for earlier, later in zip(progress_events, progress_events[1:])
        ):
            fail("Progress test failed: the percentage moved backwards.")

        text = result.extracted_text.lower()
        for expected in ("date", "transaction", "amount", "northside"):
            if expected not in text:
                fail(f"OCR test failed: expected text {expected!r} was not extracted.")

        if not result.tables or not result.table_csv_paths:
            fail("Table test failed: no table CSV was produced.")

        aligned = False
        for dataframe in result.tables:
            for _, row in dataframe.iterrows():
                row_text = " | ".join(str(value) for value in row.tolist()).lower()
                if "12/07/2026" in row_text and "northside" in row_text and "84.2" in row_text:
                    aligned = True
                    break
            if aligned:
                break
        if not aligned:
            fail(
                "Row-alignment test failed: the date, transaction, and amount were not retained in one CSV row."
            )

        print("6/7 Checking searchable PDF, output switches and manifest…", flush=True)
        required_paths = (
            result.text_path,
            result.markdown_path,
            result.json_path,
            result.searchable_pdf_path,
            result.cells_csv_path,
        )
        if any(path is None or not path.exists() for path in required_paths):
            fail("Output test failed: one or more selected output files are missing.")

        assert result.searchable_pdf_path is not None
        with fitz.open(result.searchable_pdf_path) as searchable:
            searchable_text = "\n".join(page.get_text() for page in searchable).lower()
        if not any(word in searchable_text for word in ("transaction", "northside", "amount")):
            fail("Searchable-PDF test failed: the invisible OCR text layer was not searchable.")

        manifest_path = result.output_dir / "manifest.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest.get("version") != "Version 1.0.4":
            fail("Manifest test failed: incorrect version.")
        processing = manifest.get("processing", {})
        if processing.get("preview_render_count") != 1:
            fail("Render-once test failed: manifest does not record one preview render.")
        if manifest.get("source_page_map") != [1]:
            fail("Page-map test failed: the source page was not retained correctly.")
        manifest_options = manifest.get("options", {})
        if manifest_options.get("ocr_language") != "English + Māori":
            fail("Options test failed: the selected language profile was not recorded.")
        if any(result.output_dir.rglob("*.partial")):
            fail("Atomic-write test failed: temporary .partial files remain.")
        if (result.output_dir / ".pupster-working.pdf").exists():
            fail("Cleanup test failed: the temporary working PDF remains.")
        if not (result.output_dir / "processing.log").exists():
            fail("Diagnostic-log test failed: processing.log is missing.")

    print("7/7 SELF-TEST PASSED", flush=True)
    print(
        "Finder-open helpers, source preview, 40/60 layout, responsive toolbar, plain-scroll zoom, page controls, one-pass preparation, cancellation, OCR, table alignment, searchable PDF, selected outputs and atomic saving all completed.",
        flush=True,
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"SELF-TEST FAILED: {exc}", file=sys.stderr, flush=True)
        raise
