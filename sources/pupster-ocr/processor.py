from __future__ import annotations

import csv
import gc
import io
import json
import os
import platform
import re
import shutil
import traceback
import unicodedata
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Callable, Optional

import numpy as np
import pandas as pd
import pypdfium2 as pdfium
from PIL import Image, ImageEnhance, ImageOps

SUPPORTED_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"
}


ProgressCallback = Callable[[int, str, str, Optional[Path]], None]


class DocumentPasswordError(RuntimeError):
    """Raised when a PDF requires a password before it can be read."""


class DocumentReadError(RuntimeError):
    """Raised when a document is damaged or cannot be decoded."""


class InsufficientStorageError(RuntimeError):
    """Raised when there is not enough free disk space for a safe OCR job."""


class ProcessingCancelled(RuntimeError):
    """Raised when the user requests cancellation between safe processing stages."""


class OcrEngineError(RuntimeError):
    """Raised when the local OCR/table engine cannot start or complete."""


class OutputWriteError(RuntimeError):
    """Raised when a completed result cannot be written safely to storage."""


@dataclass(frozen=True)
class ProcessingOptions:
    """User-facing OCR controls for one document.

    The defaults preserve the established single-document workflow while enabling
    page control, scan cleanup and searchable-PDF output in Version 1.0.4.
    """

    page_selection: str = "All"
    extract_tables: bool = True
    scan_cleanup: bool = True
    remove_blank_pages: bool = False
    ocr_language: str = "English"
    export_markdown: bool = True
    export_text: bool = True
    export_json: bool = True
    export_csv: bool = True
    export_searchable_pdf: bool = True

    @classmethod
    def from_dict(cls, payload: Optional[dict]) -> "ProcessingOptions":
        if not payload:
            return cls()
        allowed = cls.__dataclass_fields__
        cleaned = {key: value for key, value in payload.items() if key in allowed}
        return cls(**cleaned)

    def to_dict(self) -> dict:
        return asdict(self)


def ensure_output_folders(output_root: str | Path | None = None) -> dict[str, Path]:
    """Create the single permanent Pupster OCR Studio output root."""
    root = (
        Path(output_root).expanduser().resolve()
        if output_root is not None
        else Path.home() / "Desktop" / "Pupster OCR"
    )
    root.mkdir(parents=True, exist_ok=True)
    return {"root": root}


@dataclass(frozen=True)
class OverlayCell:
    page_no: int
    table_index: int
    row: int
    column: int
    row_span: int
    col_span: int
    text: str
    x1: float
    y1: float
    x2: float
    y2: float


@dataclass
class ProcessedDocument:
    input_path: Path
    output_dir: Path
    copied_original: Path
    text_path: Optional[Path]
    json_path: Optional[Path]
    markdown_path: Optional[Path]
    searchable_pdf_path: Optional[Path]
    cells_csv_path: Optional[Path]
    table_csv_paths: list[Path]
    table_data_paths: list[Path]
    page_image_paths: list[Path]
    page_sizes: dict[int, tuple[float, float]]
    tables: list[pd.DataFrame]
    overlays: dict[int, list[OverlayCell]]
    extracted_text: str
    processing_options: dict
    source_page_map: list[int]


def _log(callback: Optional[Callable[[str], None]], message: str) -> None:
    if callback:
        callback(message)


def _progress(
    callback: Optional[ProgressCallback],
    percent: int,
    stage: str,
    detail: str = "",
    job_dir: Optional[Path] = None,
) -> None:
    if callback:
        callback(max(0, min(100, int(percent))), stage, detail, job_dir)


def _raise_if_cancelled(cancel_check: Optional[Callable[[], bool]]) -> None:
    if cancel_check is not None and cancel_check():
        raise ProcessingCancelled("Processing was cancelled by the user.")


def _partial_path(path: Path) -> Path:
    return path.with_name(f".{path.name}.partial")


def _atomic_write_text(path: Path, text: str, *, encoding: str = "utf-8") -> None:
    partial = _partial_path(path)
    try:
        partial.unlink(missing_ok=True)
        with partial.open("w", encoding=encoding) as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        partial.replace(path)
    except Exception:
        partial.unlink(missing_ok=True)
        raise


def _atomic_write_json(path: Path, payload) -> None:
    partial = _partial_path(path)
    try:
        partial.unlink(missing_ok=True)
        with partial.open("w", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False, indent=2)
            handle.flush()
            os.fsync(handle.fileno())
        partial.replace(path)
    except Exception:
        partial.unlink(missing_ok=True)
        raise


def _atomic_copy(source: Path, destination: Path) -> None:
    partial = _partial_path(destination)
    try:
        partial.unlink(missing_ok=True)
        shutil.copy2(source, partial)
        partial.replace(destination)
    except Exception:
        partial.unlink(missing_ok=True)
        raise


def _atomic_dataframe_csv(dataframe: pd.DataFrame, path: Path) -> None:
    partial = _partial_path(path)
    try:
        partial.unlink(missing_ok=True)
        dataframe.to_csv(partial, index=False, encoding="utf-8-sig")
        partial.replace(path)
    except Exception:
        partial.unlink(missing_ok=True)
        raise


def _safe_stem(path: Path) -> str:
    # Preserve the uploaded title for human-readable folders and filenames while
    # removing only characters that macOS cannot safely use in a filename.
    safe = re.sub(r"[\x00-\x1f/:]", "-", path.stem).strip().strip(".")
    safe = re.sub(r"\s+", " ", safe)
    return safe or "Document"


def _unique_document_folder(root: Path, title: str) -> Path:
    candidate = root / title
    number = 2
    while candidate.exists():
        candidate = root / f"{title} ({number})"
        number += 1
    return candidate


def _bbox_to_top_left(bbox, page_height: float) -> tuple[float, float, float, float]:
    """Convert a Docling bounding box to top-left page coordinates."""
    if bbox is None:
        raise ValueError("Bounding box is missing")

    try:
        converted = bbox.to_top_left_origin(page_height=page_height)
        return float(converted.l), float(converted.t), float(converted.r), float(converted.b)
    except Exception:
        origin = str(getattr(bbox, "coord_origin", "TOPLEFT")).upper()
        l = float(bbox.l)
        t = float(bbox.t)
        r = float(bbox.r)
        b = float(bbox.b)
        if "BOTTOMLEFT" in origin:
            return l, page_height - t, r, page_height - b
        return l, t, r, b


def _page_sizes_from_doc(doc) -> dict[int, tuple[float, float]]:
    sizes: dict[int, tuple[float, float]] = {}
    pages = getattr(doc, "pages", {}) or {}
    if hasattr(pages, "items"):
        for page_no, page in pages.items():
            size = getattr(page, "size", None)
            if size is not None:
                sizes[int(page_no)] = (float(size.width), float(size.height))
    return sizes



def parse_page_selection(selection: str, total_pages: int) -> list[int]:
    """Parse a one-based page selection such as ``All`` or ``1-3, 7, 10-12``."""
    if total_pages < 1:
        raise DocumentReadError("The document contains no readable pages.")
    value = (selection or "All").strip()
    if value.lower() in {"all", "*", "all pages"}:
        return list(range(1, total_pages + 1))

    selected: set[int] = set()
    for raw_part in value.split(","):
        part = raw_part.strip()
        if not part:
            continue
        if "-" in part:
            start_text, end_text = [piece.strip() for piece in part.split("-", 1)]
            if not start_text.isdigit() or not end_text.isdigit():
                raise ValueError(
                    "Invalid page range. Use All, a page number, or a range such as 1-3, 7, 10-12."
                )
            start, end = int(start_text), int(end_text)
            if start > end:
                raise ValueError(f"Invalid page range {part!r}: the first page is after the last page.")
            selected.update(range(start, end + 1))
        elif part.isdigit():
            selected.add(int(part))
        else:
            raise ValueError(
                "Invalid page selection. Use All, a page number, or a range such as 1-3, 7, 10-12."
            )

    if not selected:
        raise ValueError("No pages were selected.")
    invalid = sorted(page for page in selected if page < 1 or page > total_pages)
    if invalid:
        label = ", ".join(str(page) for page in invalid[:8])
        if len(invalid) > 8:
            label += ", …"
        raise ValueError(
            f"The selected page(s) {label} are outside this {total_pages}-page document."
        )
    return sorted(selected)


def _orientation_score(image: Image.Image) -> float:
    """Score how strongly an image resembles horizontal lines of upright text."""
    sample = image.convert("L")
    sample.thumbnail((900, 900), Image.Resampling.BILINEAR)
    array = np.asarray(sample, dtype=np.float32)
    if array.size == 0:
        return 0.0
    ink = np.clip((245.0 - array) / 245.0, 0.0, 1.0)
    ink[ink < 0.06] = 0.0
    total = float(ink.sum())
    if total <= 1.0:
        return 0.0
    rows = ink.sum(axis=1)
    columns = ink.sum(axis=0)
    line_score = float(np.var(rows) / (np.mean(rows) + 1.0))
    top = float(ink[: max(1, ink.shape[0] // 2)].sum())
    bottom = total - top
    left = float(ink[:, : max(1, ink.shape[1] // 2)].sum())
    right = total - left
    top_bias = (top - bottom) / total
    left_bias = (left - right) / total
    return line_score * (1.0 + 0.10 * top_bias + 0.04 * left_bias)


def _auto_rotate_scan(image: Image.Image) -> tuple[Image.Image, int]:
    """Correct confidently sideways or upside-down scans without rotating normal pages."""
    candidates = {
        0: image,
        90: image.rotate(90, expand=True, fillcolor="white"),
        180: image.rotate(180, expand=True, fillcolor="white"),
        270: image.rotate(270, expand=True, fillcolor="white"),
    }
    scores = {angle: _orientation_score(candidate) for angle, candidate in candidates.items()}
    best_angle = max(scores, key=scores.get)
    base = max(scores[0], 1e-6)
    required_ratio = 1.22 if best_angle in {90, 270} else 1.12
    if best_angle and scores[best_angle] >= base * required_ratio:
        result = candidates[best_angle].copy()
    else:
        best_angle = 0
        result = image.copy()
    for angle, candidate in candidates.items():
        if candidate is not image and candidate is not result:
            try:
                candidate.close()
            except Exception:
                pass
    return result, best_angle


def _deskew_score(image: Image.Image) -> float:
    sample = ImageOps.autocontrast(image.convert("L"), cutoff=1)
    array = np.asarray(sample, dtype=np.float32)
    if array.size == 0:
        return 0.0
    ink = np.clip((245.0 - array) / 245.0, 0.0, 1.0)
    ink[ink < 0.08] = 0.0
    rows = ink.sum(axis=1)
    return float(np.var(rows) / (np.mean(rows) + 1.0))


def _auto_deskew_scan(image: Image.Image) -> tuple[Image.Image, float]:
    """Correct small scan skew using a conservative horizontal-projection search."""
    sample = image.convert("L")
    sample.thumbnail((1050, 1050), Image.Resampling.BILINEAR)
    base_score = _deskew_score(sample)
    best_angle = 0.0
    best_score = base_score
    for angle in (-3.0, -2.5, -2.0, -1.5, -1.0, -0.5, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0):
        rotated = sample.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC, fillcolor="white")
        score = _deskew_score(rotated)
        rotated.close()
        if score > best_score:
            best_score = score
            best_angle = angle
    sample.close()
    if abs(best_angle) >= 0.5 and best_score >= max(base_score, 1e-6) * 1.025:
        return (
            image.rotate(best_angle, expand=True, resample=Image.Resampling.BICUBIC, fillcolor="white"),
            best_angle,
        )
    return image.copy(), 0.0


def _is_probably_blank(image: Image.Image) -> bool:
    """Conservatively identify pages with essentially no visible marks."""
    sample = image.convert("L")
    sample.thumbnail((800, 800), Image.Resampling.BILINEAR)
    array = np.asarray(sample, dtype=np.uint8)
    if array.size == 0:
        return True
    dark_fraction = float(np.mean(array < 244))
    very_dark_fraction = float(np.mean(array < 220))
    standard_deviation = float(array.std())
    return dark_fraction < 0.0012 and very_dark_fraction < 0.00025 and standard_deviation < 3.0


def _enhance_scan_image(image: Image.Image) -> tuple[Image.Image, dict]:
    """Apply orientation correction, deskewing, contrast and mild sharpening."""
    base = ImageOps.exif_transpose(image).convert("RGB")
    rotated, right_angle = _auto_rotate_scan(base)
    base.close()
    deskewed, skew_angle = _auto_deskew_scan(rotated)
    rotated.close()
    enhanced = ImageOps.autocontrast(deskewed, cutoff=1)
    deskewed.close()
    enhanced = ImageEnhance.Contrast(enhanced).enhance(1.10)
    enhanced = ImageEnhance.Sharpness(enhanced).enhance(1.12)
    return enhanced.convert("RGB"), {
        "right_angle_rotation": int(right_angle),
        "deskew_angle": round(float(skew_angle), 2),
        "enhanced": True,
    }


def _open_pdf_with_fitz(source: Path):
    try:
        import fitz
        document = fitz.open(str(source))
    except Exception as exc:
        message = str(exc).lower()
        if any(word in message for word in ("password", "encrypted", "security", "credential")):
            raise DocumentPasswordError(
                "This PDF is password-protected. Save or export an unlocked copy, then process that copy."
            ) from exc
        raise DocumentReadError(
            "The PDF could not be opened. It may be damaged, incomplete, or use an unsupported PDF feature."
        ) from exc
    if getattr(document, "needs_pass", False):
        document.close()
        raise DocumentPasswordError(
            "This PDF is password-protected. Save or export an unlocked copy, then process that copy."
        )
    return document


def prepare_document_for_ocr(
    source: str | Path,
    output_dir: str | Path,
    options: ProcessingOptions,
    *,
    scale: float = 1.5,
    log_callback: Optional[Callable[[str], None]] = None,
    progress_callback: Optional[ProgressCallback] = None,
    progress_start: int = 0,
    progress_end: int = 100,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> tuple[Path, list[Path], dict[int, tuple[float, float]], list[int], dict]:
    """Render selected pages once, optionally clean scans, and build the OCR input PDF."""
    import fitz

    source_path = Path(source).expanduser().resolve()
    job_dir = Path(output_dir).expanduser().resolve()
    pages_dir = job_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    working_path = job_dir / ".pupster-working.pdf"
    partial_working = _partial_path(working_path)
    partial_working.unlink(missing_ok=True)

    is_pdf = source_path.suffix.lower() == ".pdf"
    source_pdf = _open_pdf_with_fitz(source_path) if is_pdf else None
    source_image = None
    try:
        if is_pdf:
            total_pages = int(source_pdf.page_count)
        else:
            try:
                source_image = Image.open(source_path)
                source_image.load()
            except Exception as exc:
                raise DocumentReadError(
                    "The image could not be opened. It may be damaged or use an unsupported encoding."
                ) from exc
            total_pages = 1

        selected_pages = parse_page_selection(options.page_selection, total_pages)
        output_pdf = fitz.open()
        preview_paths: list[Path] = []
        page_sizes: dict[int, tuple[float, float]] = {}
        source_page_map: list[int] = []
        summary = {
            "selected_pages": selected_pages,
            "kept_pages": 0,
            "blank_pages_removed": 0,
            "rotated_pages": 0,
            "deskewed_pages": 0,
            "enhanced_scan_pages": 0,
            "native_text_pages": 0,
            "rasterised_pages": 0,
        }

        total_selected = len(selected_pages)
        for selected_index, source_page_no in enumerate(selected_pages, start=1):
            _raise_if_cancelled(cancel_check)
            native_text = ""
            source_rect = None
            if is_pdf:
                page = source_pdf.load_page(source_page_no - 1)
                source_rect = page.rect
                try:
                    native_text = page.get_text("text").strip()
                except Exception:
                    native_text = ""
                matrix = fitz.Matrix(scale, scale)
                try:
                    pixmap = page.get_pixmap(matrix=matrix, alpha=False, colorspace=fitz.csRGB)
                    image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
                except Exception as exc:
                    raise DocumentReadError(
                        f"Page {source_page_no} could not be rendered. The PDF may be damaged on that page."
                    ) from exc
            else:
                image = ImageOps.exif_transpose(source_image).convert("RGB")

            scan_like = not native_text or len(native_text) < 24
            cleanup_report = {"right_angle_rotation": 0, "deskew_angle": 0.0, "enhanced": False}
            if options.scan_cleanup and scan_like:
                prepared, cleanup_report = _enhance_scan_image(image)
                image.close()
                image = prepared
                summary["enhanced_scan_pages"] += 1
                if cleanup_report["right_angle_rotation"]:
                    summary["rotated_pages"] += 1
                if cleanup_report["deskew_angle"]:
                    summary["deskewed_pages"] += 1
            elif native_text:
                summary["native_text_pages"] += 1

            if options.remove_blank_pages and _is_probably_blank(image):
                summary["blank_pages_removed"] += 1
                image.close()
                detail = f"Removed blank source page {source_page_no}"
                _log(log_callback, detail)
                percent = progress_start + int((progress_end - progress_start) * selected_index / total_selected)
                _progress(progress_callback, percent, "Preparing pages", detail, job_dir)
                continue

            output_page_no = len(preview_paths) + 1
            preview_path = pages_dir / f"page-{output_page_no:04d}.png"
            partial_preview = _partial_path(preview_path)
            partial_preview.unlink(missing_ok=True)
            image.save(partial_preview, "PNG", optimize=False, compress_level=1)
            partial_preview.replace(preview_path)
            preview_paths.append(preview_path)
            source_page_map.append(source_page_no)

            # Preserve native PDF text and vectors whenever scan cleanup is not needed.
            if is_pdf and native_text and not (options.scan_cleanup and scan_like):
                output_pdf.insert_pdf(source_pdf, from_page=source_page_no - 1, to_page=source_page_no - 1)
                inserted_page = output_pdf.load_page(output_pdf.page_count - 1)
                page_sizes[output_page_no] = (float(inserted_page.rect.width), float(inserted_page.rect.height))
            else:
                summary["rasterised_pages"] += 1
                if source_rect is not None:
                    # The preview and OCR PDF must use the same prepared-page
                    # aspect ratio. Deskewing can expand the raster slightly, so
                    # derive the PDF dimensions from the rendered pixels instead
                    # of squeezing the cleaned image back into the source box.
                    page_width = max(72.0, float(image.width) / max(scale, 0.1))
                    page_height = max(72.0, float(image.height) / max(scale, 0.1))
                else:
                    dpi = image.info.get("dpi", (144, 144))
                    x_dpi = float(dpi[0] or 144)
                    y_dpi = float(dpi[1] or 144)
                    page_width = max(72.0, image.width * 72.0 / x_dpi)
                    page_height = max(72.0, image.height * 72.0 / y_dpi)
                new_page = output_pdf.new_page(width=page_width, height=page_height)
                buffer = io.BytesIO()
                image.save(buffer, format="PNG", optimize=False, compress_level=1)
                new_page.insert_image(new_page.rect, stream=buffer.getvalue())
                page_sizes[output_page_no] = (page_width, page_height)

            image.close()
            summary["kept_pages"] += 1
            detail = f"Prepared page {selected_index} of {total_selected} (source page {source_page_no})"
            percent = progress_start + int((progress_end - progress_start) * selected_index / total_selected)
            _progress(progress_callback, percent, "Preparing pages", detail, job_dir)

        if not preview_paths:
            output_pdf.close()
            raise DocumentReadError(
                "No pages remain to process. The selected pages were empty or removed as blank pages."
            )
        output_pdf.save(partial_working, garbage=4, deflate=True)
        output_pdf.close()
        partial_working.replace(working_path)
        return working_path, preview_paths, page_sizes, source_page_map, summary
    finally:
        if source_pdf is not None:
            source_pdf.close()
        if source_image is not None:
            source_image.close()
        partial_working.unlink(missing_ok=True)


def _find_unicode_font() -> Optional[Path]:
    candidates = [
        Path("/System/Library/Fonts/Supplemental/Arial Unicode.ttf"),
        Path("/System/Library/Fonts/Supplemental/Arial.ttf"),
        Path("/System/Library/Fonts/Supplemental/Times New Roman.ttf"),
        Path("/System/Library/Fonts/Helvetica.ttc"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]
    return next((path for path in candidates if path.exists()), None)


def generate_searchable_pdf(
    working_pdf: Path,
    doc,
    output_path: Path,
    page_sizes: dict[int, tuple[float, float]],
    *,
    log_callback: Optional[Callable[[str], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> None:
    """Add an invisible local OCR text layer while preserving the visible pages."""
    import fitz

    pdf = fitz.open(str(working_pdf))
    font_path = _find_unicode_font()
    font_name = "ocrunicode" if font_path else "helv"
    inserted = 0
    try:
        native_pages = {
            page_no
            for page_no in range(1, pdf.page_count + 1)
            if len(pdf.load_page(page_no - 1).get_text("text").strip()) >= 16
        }
        for item, _level in doc.iterate_items(with_groups=False, traverse_pictures=False):
            _raise_if_cancelled(cancel_check)
            item_text = str(getattr(item, "text", "") or "").strip()
            if not item_text:
                continue
            for provenance in list(getattr(item, "prov", []) or []):
                page_no = int(getattr(provenance, "page_no", 0) or 0)
                if page_no < 1 or page_no > pdf.page_count or page_no in native_pages:
                    continue
                bbox = getattr(provenance, "bbox", None)
                if bbox is None:
                    continue
                source_width, source_height = page_sizes.get(page_no, (0.0, 0.0))
                if source_width <= 0 or source_height <= 0:
                    continue
                x1, y1, x2, y2 = _bbox_to_top_left(bbox, source_height)
                page = pdf.load_page(page_no - 1)
                sx = page.rect.width / source_width
                sy = page.rect.height / source_height
                rect = fitz.Rect(x1 * sx, y1 * sy, x2 * sx, y2 * sy)
                if rect.is_empty or rect.width < 1 or rect.height < 1:
                    continue
                try:
                    if font_path:
                        page.insert_font(fontname=font_name, fontfile=str(font_path))
                    fontsize = max(4.0, min(18.0, rect.height * 0.72))
                    result = page.insert_textbox(
                        rect,
                        item_text,
                        fontname=font_name,
                        fontfile=str(font_path) if font_path else None,
                        fontsize=fontsize,
                        render_mode=3,
                        overlay=True,
                    )
                    if result < 0:
                        page.insert_textbox(
                            rect,
                            item_text,
                            fontname=font_name,
                            fontfile=str(font_path) if font_path else None,
                            fontsize=max(3.0, fontsize * 0.68),
                            render_mode=3,
                            overlay=True,
                        )
                    inserted += 1
                except Exception:
                    # A single unusual glyph or malformed bounding box must not
                    # prevent the remainder of the searchable PDF from being built.
                    continue
        partial = _partial_path(output_path)
        partial.unlink(missing_ok=True)
        pdf.save(partial, garbage=4, deflate=True)
        partial.replace(output_path)
        _log(log_callback, f"Searchable PDF created with {inserted} invisible text region(s).")
    finally:
        pdf.close()
        _partial_path(output_path).unlink(missing_ok=True)


def render_document_preview(
    source: str | Path,
    output_dir: str | Path,
    *,
    scale: float = 1.5,
    log_callback: Optional[Callable[[str], None]] = None,
    progress_callback: Optional[ProgressCallback] = None,
    progress_start: int = 0,
    progress_end: int = 100,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> tuple[list[Path], dict[int, tuple[float, float]]]:
    """Render each visible page once for the UI and saved job output.

    PNG compression is intentionally kept light. This produces the same clear
    preview while reducing CPU time during large, multi-page jobs.
    """
    source_path = Path(source).expanduser().resolve()
    preview_dir = Path(output_dir).expanduser().resolve()
    preview_dir.mkdir(parents=True, exist_ok=True)

    rendered: list[Path] = []
    page_sizes: dict[int, tuple[float, float]] = {}
    _raise_if_cancelled(cancel_check)

    if source_path.suffix.lower() == ".pdf":
        _log(log_callback, "Opening the PDF and rendering its pages once for the document view…")
        try:
            document = pdfium.PdfDocument(str(source_path))
        except Exception as exc:
            message = str(exc).lower()
            if any(word in message for word in ("password", "encrypted", "security", "credential")):
                raise DocumentPasswordError(
                    "This PDF is password-protected. Save or export an unlocked copy, then process that copy."
                ) from exc
            raise DocumentReadError(
                "The PDF could not be opened. It may be damaged, incomplete, or use an unsupported PDF feature."
            ) from exc
        try:
            page_count = len(document)
            if page_count < 1:
                raise DocumentReadError("The PDF contains no readable pages.")
            for index in range(page_count):
                _raise_if_cancelled(cancel_check)
                page_no = index + 1
                page = None
                bitmap = None
                image = None
                output = preview_dir / f"page-{page_no:04d}.png"
                partial_output = _partial_path(output)
                try:
                    partial_output.unlink(missing_ok=True)
                    page = document[index]
                    width, height = page.get_size()
                    page_sizes[page_no] = (float(width), float(height))
                    bitmap = page.render(scale=scale)
                    image = bitmap.to_pil().convert("RGB")
                    # compress_level=1 is much faster than Pillow's default and
                    # preserves the exact pixels needed for overlays and zooming.
                    image.save(partial_output, "PNG", optimize=False, compress_level=1)
                    partial_output.replace(output)
                    rendered.append(output)
                except ProcessingCancelled:
                    raise
                except Exception as exc:
                    output.unlink(missing_ok=True)
                    partial_output.unlink(missing_ok=True)
                    raise DocumentReadError(
                        f"Page {page_no} could not be rendered. The PDF may be damaged on that page."
                    ) from exc
                finally:
                    try:
                        if image is not None:
                            image.close()
                    except Exception:
                        pass
                    try:
                        if bitmap is not None:
                            bitmap.close()
                    except Exception:
                        pass
                    try:
                        if page is not None:
                            page.close()
                    except Exception:
                        pass

                span = max(0, progress_end - progress_start)
                percent = progress_start + round(span * page_no / page_count)
                _progress(
                    progress_callback,
                    percent,
                    "Preparing pages",
                    f"Rendered page {page_no} of {page_count}",
                )
        finally:
            try:
                document.close()
            except Exception:
                pass
    else:
        _log(log_callback, "Preparing the image once for the document view…")
        _raise_if_cancelled(cancel_check)
        output = preview_dir / "page-0001.png"
        partial_output = _partial_path(output)
        try:
            partial_output.unlink(missing_ok=True)
            with Image.open(source_path) as image:
                image.seek(0)
                rgb = image.convert("RGB")
                try:
                    page_sizes[1] = (float(rgb.width), float(rgb.height))
                    rgb.save(partial_output, "PNG", optimize=False, compress_level=1)
                finally:
                    rgb.close()
                partial_output.replace(output)
                rendered.append(output)
        except ProcessingCancelled:
            raise
        except Exception as exc:
            output.unlink(missing_ok=True)
            partial_output.unlink(missing_ok=True)
            raise DocumentReadError(
                "The image could not be opened. It may be damaged or use an unsupported encoding."
            ) from exc
        _progress(progress_callback, progress_end, "Preparing pages", "Rendered page 1 of 1")

    _raise_if_cancelled(cancel_check)
    if not rendered:
        raise DocumentReadError("The document did not produce any preview pages.")
    return rendered, page_sizes

def _build_converter(options: Optional[ProcessingOptions] = None):
    """Create an in-process Docling converter. No HTTP/API server is used."""
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import (
        PdfPipelineOptions,
        RapidOcrOptions,
        TableFormerMode,
    )
    from docling.document_converter import DocumentConverter, PdfFormatOption

    selected = options or ProcessingOptions()
    pipeline = PdfPipelineOptions()
    pipeline.do_ocr = True
    pipeline.ocr_options = RapidOcrOptions(
        lang=["english"],
        backend="onnxruntime",
        text_score=0.45,
        force_full_page_ocr=False,
    )
    pipeline.do_table_structure = bool(selected.extract_tables)
    if selected.extract_tables:
        pipeline.table_structure_options.mode = TableFormerMode.ACCURATE
        pipeline.table_structure_options.do_cell_matching = True

    # Local-only document processing. Model files may be downloaded on the
    # first installation/self-test, but documents are not sent to a service.
    if hasattr(pipeline, "enable_remote_services"):
        pipeline.enable_remote_services = False
    if hasattr(pipeline, "allow_external_plugins"):
        pipeline.allow_external_plugins = False
    if hasattr(pipeline, "do_picture_description"):
        pipeline.do_picture_description = False
    if hasattr(pipeline, "do_picture_classification"):
        pipeline.do_picture_classification = False
    if hasattr(pipeline, "do_code_enrichment"):
        pipeline.do_code_enrichment = False
    if hasattr(pipeline, "do_formula_enrichment"):
        pipeline.do_formula_enrichment = False

    return DocumentConverter(
        allowed_formats=[InputFormat.PDF],
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline)},
    )


def _collect_tables_and_overlays(
    doc,
    output_dir: Path,
    page_sizes: dict[int, tuple[float, float]],
    log_callback: Optional[Callable[[str], None]],
    *,
    export_csv: bool,
    cancel_check: Optional[Callable[[], bool]] = None,
    retain_in_memory: bool = True,
) -> tuple[
    list[pd.DataFrame],
    list[Path],
    list[Path],
    dict[int, list[OverlayCell]],
    Optional[Path],
    Path,
    int,
]:
    """Export tables and grid records without duplicating every cell in memory."""
    tables: list[pd.DataFrame] = []
    table_data_paths: list[Path] = []
    exported_table_paths: list[Path] = []
    overlays: dict[int, list[OverlayCell]] = {}
    grid_cell_count = 0

    internal_dir = output_dir / ".pupster-data"
    internal_dir.mkdir(parents=True, exist_ok=True)
    tables_dir = output_dir / "tables" if export_csv else internal_dir / "tables"
    tables_dir.mkdir(parents=True, exist_ok=True)

    doc_tables = list(getattr(doc, "tables", []) or [])
    _log(log_callback, f"Detected {len(doc_tables)} table(s).")

    cells_data = (output_dir / "cells.csv") if export_csv else (internal_dir / "cells.csv")
    partial_cells = _partial_path(cells_data)
    fieldnames = [
        "page", "table", "row", "column", "row_span", "column_span",
        "text", "x1", "y1", "x2", "y2", "page_width", "page_height",
    ]

    try:
        partial_cells.unlink(missing_ok=True)
        with partial_cells.open("w", newline="", encoding="utf-8-sig") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            writer.writeheader()

            for table_index, table in enumerate(doc_tables, start=1):
                _raise_if_cancelled(cancel_check)
                dataframe = table.export_to_dataframe(doc=doc)
                dataframe.columns = [str(col) for col in dataframe.columns]
                if retain_in_memory:
                    tables.append(dataframe)

                table_csv = tables_dir / f"table-{table_index:03d}.csv"
                _atomic_dataframe_csv(dataframe, table_csv)
                table_data_paths.append(table_csv)
                if export_csv:
                    exported_table_paths.append(table_csv)

                provenance = list(getattr(table, "prov", []) or [])
                page_no = int(provenance[0].page_no) if provenance else 1
                page_width, page_height = page_sizes.get(page_no, (1.0, 1.0))

                table_bbox = None
                if provenance and getattr(provenance[0], "bbox", None) is not None:
                    try:
                        table_bbox = _bbox_to_top_left(provenance[0].bbox, page_height)
                    except Exception:
                        table_bbox = None

                data = getattr(table, "data", None)
                cells = getattr(data, "table_cells", []) or []
                num_rows = max(int(getattr(data, "num_rows", 0) or 0), 1)
                num_cols = max(int(getattr(data, "num_cols", 0) or 0), 1)

                for cell_index, cell in enumerate(cells, start=1):
                    if cell_index % 100 == 0:
                        _raise_if_cancelled(cancel_check)
                    row = int(getattr(cell, "start_row_offset_idx", 0))
                    column = int(getattr(cell, "start_col_offset_idx", 0))
                    row_span = int(getattr(cell, "row_span", 1) or 1)
                    col_span = int(getattr(cell, "col_span", 1) or 1)
                    cell_text = str(getattr(cell, "text", "") or "")

                    cell_bbox = getattr(cell, "bbox", None)
                    if cell_bbox is not None:
                        x1, y1, x2, y2 = _bbox_to_top_left(cell_bbox, page_height)
                    elif table_bbox is not None:
                        tx1, ty1, tx2, ty2 = table_bbox
                        col_width = (tx2 - tx1) / num_cols
                        row_height = (ty2 - ty1) / num_rows
                        x1 = tx1 + column * col_width
                        x2 = tx1 + min(column + col_span, num_cols) * col_width
                        y1 = ty1 + row * row_height
                        y2 = ty1 + min(row + row_span, num_rows) * row_height
                    else:
                        continue

                    if retain_in_memory:
                        overlays.setdefault(page_no, []).append(
                            OverlayCell(
                                page_no=page_no,
                                table_index=table_index,
                                row=row,
                                column=column,
                                row_span=row_span,
                                col_span=col_span,
                                text=cell_text,
                                x1=float(x1),
                                y1=float(y1),
                                x2=float(x2),
                                y2=float(y2),
                            )
                        )
                    writer.writerow({
                        "page": page_no,
                        "table": table_index,
                        "row": row,
                        "column": column,
                        "row_span": row_span,
                        "column_span": col_span,
                        "text": cell_text,
                        "x1": round(float(x1), 3),
                        "y1": round(float(y1), 3),
                        "x2": round(float(x2), 3),
                        "y2": round(float(y2), 3),
                        "page_width": round(float(page_width), 3),
                        "page_height": round(float(page_height), 3),
                    })
                    grid_cell_count += 1

                if not retain_in_memory:
                    del dataframe

            handle.flush()
            os.fsync(handle.fileno())
        partial_cells.replace(cells_data)
    except Exception:
        partial_cells.unlink(missing_ok=True)
        raise

    exported_cells = cells_data if export_csv else None
    return (
        tables,
        exported_table_paths,
        table_data_paths,
        overlays,
        exported_cells,
        cells_data,
        grid_cell_count,
    )


def _normalise_extracted_text(text: str, ocr_language: str = "English") -> str:
    """Conservatively tidy OCR artefacts without rewriting document content."""
    text = unicodedata.normalize("NFC", text)
    # Bank statements commonly use "OD" after an overdrawn balance. OCR often
    # confuses the letter O with zero and joins it directly to the amount.
    text = re.sub(
        r"(?<![\w.])(-?\$?\d[\d,]*\.\d{2})0D\b",
        r"\1 OD",
        text,
    )
    text = re.sub(
        r"(?<![\w.])(-?\$?\d[\d,]*\.\d{2})\s*OD\b",
        r"\1 OD",
        text,
    )
    return text


def load_saved_document(job_dir: str | Path) -> ProcessedDocument:
    """Reconstruct a previously processed job without running OCR again."""
    output_dir = Path(job_dir).expanduser().resolve()
    manifest_path = output_dir / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"Saved OCR manifest not found: {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    outputs = manifest.get("outputs", {}) or {}
    original_value = outputs.get("original") or manifest.get("copied_original")
    original_candidates: list[Path] = []
    if original_value:
        candidate = Path(str(original_value))
        if candidate.exists():
            original_candidates.append(candidate)
    original_candidates.extend(sorted(output_dir.glob("original.*")))
    original_candidates.extend(
        sorted(path for path in output_dir.iterdir() if path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS)
    )
    if not original_candidates:
        raise FileNotFoundError(f"Saved original document not found in: {output_dir}")
    copied_original = original_candidates[0]

    source_value = str(manifest.get("source_file", copied_original))
    input_path = Path(source_value).expanduser()
    if not input_path.exists():
        input_path = copied_original

    def existing_output(key: str) -> Optional[Path]:
        value = outputs.get(key)
        if not value:
            return None
        candidate = Path(str(value))
        return candidate if candidate.exists() else None

    text_path = existing_output("extracted_text")
    json_path = existing_output("document_json")
    markdown_path = existing_output("document_markdown")
    searchable_pdf_path = existing_output("searchable_pdf")
    cells_csv = existing_output("cells_csv")
    cells_data = existing_output("cells_data") or cells_csv

    preview_text = existing_output("preview_text") or text_path
    extracted_text = preview_text.read_text(encoding="utf-8") if preview_text else ""

    exported_tables = [Path(str(value)) for value in outputs.get("table_csv_files", [])]
    exported_tables = [path for path in exported_tables if path.exists()]
    table_data_paths = [Path(str(value)) for value in outputs.get("table_data_files", [])]
    table_data_paths = [path for path in table_data_paths if path.exists()]
    if not table_data_paths:
        table_data_paths = exported_tables
    if not table_data_paths:
        table_data_paths = sorted((output_dir / "tables").glob("*.csv"))
    hidden_tables = output_dir / ".pupster-data" / "tables"
    if not table_data_paths and hidden_tables.exists():
        table_data_paths = sorted(hidden_tables.glob("*.csv"))

    page_paths = sorted((output_dir / "pages").glob("page-*.png"))
    tables = [pd.read_csv(path, dtype=str, keep_default_na=False) for path in table_data_paths]

    overlays: dict[int, list[OverlayCell]] = {}
    page_sizes: dict[int, tuple[float, float]] = {}
    if cells_data and cells_data.exists():
        with cells_data.open("r", newline="", encoding="utf-8-sig") as handle:
            for record in csv.DictReader(handle):
                try:
                    page_no = int(record.get("page", "1"))
                    page_width = float(record.get("page_width", "0") or 0)
                    page_height = float(record.get("page_height", "0") or 0)
                    if page_width > 0 and page_height > 0:
                        page_sizes[page_no] = (page_width, page_height)
                    overlays.setdefault(page_no, []).append(
                        OverlayCell(
                            page_no=page_no,
                            table_index=int(record.get("table", "1")),
                            row=int(record.get("row", "0")),
                            column=int(record.get("column", "0")),
                            row_span=int(record.get("row_span", "1")),
                            col_span=int(record.get("column_span", "1")),
                            text=record.get("text", ""),
                            x1=float(record.get("x1", "0")),
                            y1=float(record.get("y1", "0")),
                            x2=float(record.get("x2", "0")),
                            y2=float(record.get("y2", "0")),
                        )
                    )
                except (TypeError, ValueError):
                    continue

    for page_no, page_path in enumerate(page_paths, start=1):
        if page_no not in page_sizes:
            with Image.open(page_path) as image:
                page_sizes[page_no] = (float(image.width), float(image.height))

    return ProcessedDocument(
        input_path=input_path,
        output_dir=output_dir,
        copied_original=copied_original,
        text_path=text_path,
        json_path=json_path,
        markdown_path=markdown_path,
        searchable_pdf_path=searchable_pdf_path,
        cells_csv_path=cells_csv,
        table_csv_paths=exported_tables,
        table_data_paths=table_data_paths,
        page_image_paths=page_paths,
        page_sizes=page_sizes,
        tables=tables,
        overlays=overlays,
        extracted_text=extracted_text,
        processing_options=manifest.get("options", {}) or {},
        source_page_map=[int(value) for value in manifest.get("source_page_map", [])],
    )


def process_document(
    input_file: str | Path,
    log_callback: Optional[Callable[[str], None]] = None,
    progress_callback: Optional[ProgressCallback] = None,
    output_root: str | Path | None = None,
    *,
    options: Optional[ProcessingOptions | dict] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
    retain_result_data: bool = True,
) -> ProcessedDocument:
    source = Path(input_file).expanduser().resolve()
    selected_options = (
        options
        if isinstance(options, ProcessingOptions)
        else ProcessingOptions.from_dict(options if isinstance(options, dict) else None)
    )
    current_stage = "Validating document"

    if not source.exists() or not source.is_file():
        raise FileNotFoundError(f"Document does not exist: {source}")
    if source.suffix.lower() not in SUPPORTED_EXTENSIONS:
        raise ValueError("Unsupported file type. Use PDF, PNG, JPEG, TIFF, BMP, or WEBP.")
    if source.stat().st_size <= 0:
        raise DocumentReadError("The selected file is empty.")
    effective_outputs = (
        selected_options.export_markdown,
        selected_options.export_text,
        selected_options.export_json,
        selected_options.export_searchable_pdf,
        selected_options.export_csv and selected_options.extract_tables,
    )
    if not any(effective_outputs):
        if selected_options.export_csv and not selected_options.extract_tables:
            raise ValueError(
                "CSV output requires table extraction. Turn on table extraction or choose another output format."
            )
        raise ValueError("Choose at least one output format in OCR options.")
    try:
        with source.open("rb") as handle:
            handle.read(1)
    except PermissionError as exc:
        raise DocumentReadError(
            "Pupster OCR Studio does not have permission to read this document. "
            "Copy it to Documents or Desktop and try again."
        ) from exc
    except OSError as exc:
        raise DocumentReadError(f"The document could not be read: {exc}") from exc

    _raise_if_cancelled(cancel_check)
    _progress(progress_callback, 0, current_stage, "Checking the selected file")

    try:
        output_folders = ensure_output_folders(output_root)
    except OSError as exc:
        raise OutputWriteError(
            "The Pupster OCR output folder could not be created. Check Desktop permissions and free storage."
        ) from exc
    output_root_path = output_folders["root"]

    try:
        free_bytes = shutil.disk_usage(output_root_path).free
    except OSError as exc:
        raise OutputWriteError("Available storage could not be checked.") from exc
    required_bytes = max(600 * 1024 * 1024, source.stat().st_size * 8 + 200 * 1024 * 1024)
    if free_bytes < required_bytes:
        raise InsufficientStorageError(
            "There is not enough free storage for this OCR job. "
            f"At least {required_bytes / (1024 ** 2):.0f} MB is required."
        )

    document_title = _safe_stem(source)
    output_dir = _unique_document_folder(output_root_path, document_title)
    try:
        output_dir.mkdir(parents=True, exist_ok=False)
    except OSError as exc:
        raise OutputWriteError(
            "The document result folder could not be created. Check Desktop permissions."
        ) from exc

    log_path = output_dir / "processing.log"
    log_lines: list[str] = []

    def emit(message: str) -> None:
        clean = message.rstrip()
        timestamped = f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {clean}"
        log_lines.append(timestamped)
        try:
            with log_path.open("a", encoding="utf-8") as handle:
                handle.write(timestamped + "\n")
        except OSError:
            pass
        _log(log_callback, clean)

    def stage(percent: int, name: str, detail: str) -> None:
        nonlocal current_stage
        current_stage = name
        _progress(progress_callback, percent, name, detail, output_dir)

    copied_original = output_dir / f"{document_title}{source.suffix.lower()}"
    working_path = output_dir / ".pupster-working.pdf"

    try:
        emit(f"Pupster OCR Studio Version 1.0.4 started for: {source}")
        emit(f"Options: {json.dumps(selected_options.to_dict(), ensure_ascii=False, sort_keys=True)}")
        stage(1, "Preparing job", "Creating the document result folder")
        _raise_if_cancelled(cancel_check)

        emit("Copying the original document into its result folder…")
        current_stage = "Copying original"
        _atomic_copy(source, copied_original)
        stage(4, "Preparing job", "Original document copied safely")
        _raise_if_cancelled(cancel_check)

        emit("Preparing the selected pages and applying conservative scan cleanup…")
        (
            working_path,
            page_images,
            preview_sizes,
            source_page_map,
            cleanup_summary,
        ) = prepare_document_for_ocr(
            copied_original,
            output_dir,
            selected_options,
            scale=1.5,
            log_callback=emit,
            progress_callback=lambda percent, name, detail, _job: stage(percent, name, detail),
            progress_start=5,
            progress_end=25,
            cancel_check=cancel_check,
        )

        page_count = len(page_images)
        _raise_if_cancelled(cancel_check)
        emit("Loading the local Docling and RapidOCR processing pipeline…")
        stage(27, "Loading OCR engine", "Loading local OCR and table models")
        try:
            converter = _build_converter(selected_options)
        except Exception as exc:
            raise OcrEngineError(
                "The local OCR engine could not be loaded. Run SELF TEST.command or INSTALL OR REPAIR.command."
            ) from exc

        _raise_if_cancelled(cancel_check)
        table_detail = "accurate table extraction enabled" if selected_options.extract_tables else "table extraction disabled"
        emit(
            "Processing locally: embedded PDF text is retained where available, OCR is applied "
            f"to scanned pages, and {table_detail}."
        )
        stage(32, "OCR and table analysis", f"Analysing {page_count} page(s). This is normally the longest stage.")
        try:
            conversion_result = converter.convert(working_path, raises_on_error=True)
        except Exception as exc:
            message = str(exc).lower()
            if any(word in message for word in ("password", "encrypted", "security", "credential")):
                raise DocumentPasswordError(
                    "This PDF is password-protected. Save or export an unlocked copy and try again."
                ) from exc
            if any(word in message for word in ("corrupt", "damaged", "malformed", "invalid pdf", "cannot open")):
                raise DocumentReadError(
                    "The document could not be analysed because it appears damaged or incomplete."
                ) from exc
            raise OcrEngineError(
                "The local OCR engine could not complete this document. Technical details were saved in ERROR.txt."
            ) from exc
        doc = conversion_result.document
        stage(74, "OCR and table analysis", f"Recognition completed for {page_count} page(s)")
        _raise_if_cancelled(cancel_check)

        page_sizes = _page_sizes_from_doc(doc)
        for page_no, size in preview_sizes.items():
            page_sizes.setdefault(page_no, size)

        internal_dir = output_dir / ".pupster-data"
        internal_dir.mkdir(parents=True, exist_ok=True)

        json_path: Optional[Path] = None
        if selected_options.export_json:
            emit("Saving the complete Docling JSON record…")
            stage(78, "Saving document data", "Writing the complete JSON record")
            json_path = output_dir / f"{document_title} - document.json"
            current_stage = "Saving document JSON"
            document_payload = doc.export_to_dict()
            _atomic_write_json(json_path, document_payload)
            del document_payload
            gc.collect()
            _raise_if_cancelled(cancel_check)

        emit("Preparing extracted text…")
        stage(82, "Saving extracted text", "Preparing text and Markdown outputs")
        try:
            extracted_text = doc.export_to_text(traverse_pictures=True)
        except TypeError:
            extracted_text = doc.export_to_text()
        extracted_text = _normalise_extracted_text(extracted_text, selected_options.ocr_language)
        preview_text_path = internal_dir / "extracted-text.txt"
        _atomic_write_text(preview_text_path, extracted_text)

        text_path: Optional[Path] = None
        if selected_options.export_text:
            text_path = output_dir / f"{document_title} - extracted text.txt"
            _atomic_write_text(text_path, extracted_text)

        markdown_path: Optional[Path] = None
        if selected_options.export_markdown:
            markdown_path = output_dir / f"{document_title} - document.md"
            _atomic_write_text(markdown_path, doc.export_to_markdown())
        _raise_if_cancelled(cancel_check)

        tables: list[pd.DataFrame] = []
        table_paths: list[Path] = []
        table_data_paths: list[Path] = []
        overlays: dict[int, list[OverlayCell]] = {}
        cells_csv: Optional[Path] = None
        cells_data: Optional[Path] = None
        grid_cell_count = 0
        if selected_options.extract_tables:
            emit("Building table data and the page grid…")
            stage(87, "Exporting tables", "Building table data and grid coordinates")
            (
                tables,
                table_paths,
                table_data_paths,
                overlays,
                cells_csv,
                cells_data,
                grid_cell_count,
            ) = _collect_tables_and_overlays(
                doc,
                output_dir,
                page_sizes,
                emit,
                export_csv=selected_options.export_csv,
                cancel_check=cancel_check,
                retain_in_memory=retain_result_data,
            )
            _raise_if_cancelled(cancel_check)

            if selected_options.export_csv:
                stage(92, "Organising results", "Applying document-based CSV filenames")
                if cells_csv is not None:
                    named_cells = output_dir / f"{document_title} - cells.csv"
                    cells_csv.replace(named_cells)
                    if cells_data == cells_csv:
                        cells_data = named_cells
                    cells_csv = named_cells
                named_table_paths: list[Path] = []
                for index, table_path in enumerate(table_paths, start=1):
                    _raise_if_cancelled(cancel_check)
                    named_path = table_path.with_name(f"{document_title} - table {index:03d}.csv")
                    table_path.replace(named_path)
                    named_table_paths.append(named_path)
                    table_data_paths = [named_path if path == table_path else path for path in table_data_paths]
                table_paths = named_table_paths
        else:
            emit("Table extraction was disabled for this document.")

        searchable_pdf_path: Optional[Path] = None
        if selected_options.export_searchable_pdf:
            emit("Creating a searchable PDF with an invisible local OCR text layer…")
            stage(95, "Creating searchable PDF", "Adding searchable text without changing the visible pages")
            searchable_pdf_path = output_dir / f"{document_title} - searchable.pdf"
            generate_searchable_pdf(
                working_path,
                doc,
                searchable_pdf_path,
                page_sizes,
                log_callback=emit,
                cancel_check=cancel_check,
            )
            _raise_if_cancelled(cancel_check)

        stage(98, "Finalising results", "Writing the completed job manifest")
        manifest = {
            "product": "Pupster OCR Studio",
            "version": "Version 1.0.4",
            "status": "completed",
            "source_file": str(source),
            "copied_original": str(copied_original),
            "processed_at": datetime.now().isoformat(timespec="seconds"),
            "options": selected_options.to_dict(),
            "source_page_map": source_page_map,
            "processing": {
                "document_engine": "Docling 2.115.0",
                "ocr_engine": "RapidOCR / ONNX Runtime",
                "ocr_language_profile": selected_options.ocr_language,
                "ocr_selection": "automatic image-region OCR; full-page OCR not forced",
                "table_mode": "accurate" if selected_options.extract_tables else "disabled",
                "preview_render_scale": 1.5,
                "preview_render_count": 1,
                "scan_cleanup": cleanup_summary,
                "architecture": platform.machine(),
            },
            "outputs": {
                "original": str(copied_original),
                "preview_text": str(preview_text_path),
                "extracted_text": str(text_path) if text_path else None,
                "document_markdown": str(markdown_path) if markdown_path else None,
                "document_json": str(json_path) if json_path else None,
                "searchable_pdf": str(searchable_pdf_path) if searchable_pdf_path else None,
                "cells_csv": str(cells_csv) if cells_csv else None,
                "cells_data": str(cells_data) if cells_data else None,
                "table_csv_files": [str(path) for path in table_paths],
                "table_data_files": [str(path) for path in table_data_paths],
                "page_images": [str(path) for path in page_images],
            },
            "summary": {
                "pages": page_count,
                "source_pages_selected": len(cleanup_summary.get("selected_pages", [])),
                "blank_pages_removed": cleanup_summary.get("blank_pages_removed", 0),
                "tables": len(table_data_paths),
                "grid_cells": grid_cell_count,
            },
        }
        _atomic_write_json(output_dir / "manifest.json", manifest)
        working_path.unlink(missing_ok=True)
        stage(100, "Completed", "All selected outputs were saved")
        emit(f"Completed successfully. Results saved to: {output_dir}")

        return ProcessedDocument(
            input_path=source,
            output_dir=output_dir,
            copied_original=copied_original,
            text_path=text_path,
            json_path=json_path,
            markdown_path=markdown_path,
            searchable_pdf_path=searchable_pdf_path,
            cells_csv_path=cells_csv,
            table_csv_paths=table_paths,
            table_data_paths=table_data_paths,
            page_image_paths=page_images,
            page_sizes=page_sizes,
            tables=tables,
            overlays=overlays,
            extracted_text=extracted_text,
            processing_options=selected_options.to_dict(),
            source_page_map=source_page_map,
        )
    except ProcessingCancelled:
        try:
            working_path.unlink(missing_ok=True)
        except Exception:
            pass
        emit("Processing cancelled by the user.")
        raise
    except Exception as exc:
        try:
            working_path.unlink(missing_ok=True)
        except Exception:
            pass
        details = traceback.format_exc()
        friendly = str(exc) or exc.__class__.__name__
        mapped: Exception
        if isinstance(exc, (DocumentPasswordError, DocumentReadError, InsufficientStorageError, OcrEngineError, OutputWriteError, ValueError, FileNotFoundError)):
            mapped = exc
        elif isinstance(exc, PermissionError):
            mapped = OutputWriteError(
                "Pupster OCR Studio could not write a result file. Check Desktop permissions and free storage."
            )
        elif isinstance(exc, OSError) and current_stage.lower().startswith(("saving", "exporting", "organising", "finalising", "copying", "creating")):
            mapped = OutputWriteError(
                "A result file could not be written. Check Desktop permissions and available storage."
            )
        else:
            mapped = exc

        error_report = (
            "PUPSTER OCR STUDIO — PROCESSING ERROR\n"
            "=====================================\n"
            f"Time: {datetime.now().isoformat(timespec='seconds')}\n"
            f"Source: {source}\n"
            f"Stage: {current_stage}\n"
            f"Options: {json.dumps(selected_options.to_dict(), ensure_ascii=False)}\n"
            f"Error: {friendly}\n\n"
            "TECHNICAL DETAILS\n"
            "-----------------\n"
            f"{details}"
        )
        try:
            _atomic_write_text(output_dir / "ERROR.txt", error_report)
        except Exception:
            pass
        emit(f"Processing failed during '{current_stage}'. Full details were saved to ERROR.txt.")
        if mapped is exc:
            raise
        raise mapped from exc

