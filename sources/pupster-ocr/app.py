from __future__ import annotations

import json
import multiprocessing as mp
import os
import queue as queue_module
import re
import shutil
import subprocess
import sys
import time
import threading
import traceback
from pathlib import Path
from urllib.parse import unquote, urlparse
from typing import Optional

import tkinter as tk
from tkinter import filedialog, messagebox, ttk
import tkinter.font as tkfont

from PIL import Image, ImageTk


from processor import (
    OverlayCell,
    ProcessedDocument,
    ProcessingCancelled,
    ProcessingOptions,
    SUPPORTED_EXTENSIONS,
    ensure_output_folders,
    load_saved_document,
    parse_page_selection,
    process_document,
)

APP_VERSION = "1.0.4"
APP_TITLE = f"Pupster OCR Studio — Version {APP_VERSION}"
APP_ROOT = Path(__file__).resolve().parent
def _preferences_dir() -> Path:
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Pupster OCR Studio"
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
        return base / "Pupster OCR Studio"
    base = Path(os.environ.get("XDG_CONFIG_HOME", str(Path.home() / ".config")))
    return base / "pupster-ocr"

PREFERENCES_PATH = _preferences_dir() / "preferences.json"
DEFAULT_SPLITTER_RATIO = 0.40
LAYOUT_SCHEMA_VERSION = 2
PREVIEW_CACHE_DIR = PREFERENCES_PATH.parent / "Preview Cache"
FILE_TYPES = [
    ("Documents", "*.pdf *.png *.jpg *.jpeg *.tif *.tiff *.bmp *.webp"),
    ("PDF", "*.pdf"),
    ("Images", "*.png *.jpg *.jpeg *.tif *.tiff *.bmp *.webp"),
    ("All files", "*.*"),
]


def _processing_worker_entry(input_path: str, options_payload: dict, event_queue, cancel_event) -> None:
    """Run OCR in a separate process with cooperative and forced cancellation."""
    heartbeat_stop = threading.Event()
    state_lock = threading.Lock()
    state = {
        "percent": 0,
        "stage": "Starting",
        "detail": "Starting the local OCR worker",
        "job_dir": "",
    }

    def safe_put(payload: dict) -> None:
        try:
            event_queue.put(payload)
        except (BrokenPipeError, EOFError, OSError):
            pass

    def emit_log(message: str) -> None:
        safe_put({"type": "log", "message": message})

    def emit_progress(percent: int, stage: str, detail: str, job_dir) -> None:
        payload = {
            "type": "progress",
            "percent": int(percent),
            "stage": stage,
            "detail": detail,
            "job_dir": str(job_dir) if job_dir else "",
        }
        with state_lock:
            state.update(payload)
        safe_put(payload)

    def heartbeat() -> None:
        # Docling's whole-document conversion is blocking and does not expose a
        # reliable per-page callback. Heartbeats confirm that the engine remains
        # active without inventing a fake percentage.
        while not heartbeat_stop.wait(5.0):
            if cancel_event.is_set():
                continue
            with state_lock:
                snapshot = dict(state)
            if snapshot.get("stage") == "OCR and table analysis":
                detail = str(snapshot.get("detail", ""))
                if "engine is active" not in detail.lower():
                    detail = f"{detail} · Local OCR engine is active" if detail else "Local OCR engine is active"
                safe_put({
                    "type": "progress",
                    "percent": int(snapshot.get("percent", 31)),
                    "stage": "OCR and table analysis",
                    "detail": detail,
                    "job_dir": str(snapshot.get("job_dir", "")),
                })

    heartbeat_thread = threading.Thread(target=heartbeat, daemon=True)
    heartbeat_thread.start()

    def stop_heartbeat() -> None:
        heartbeat_stop.set()
        heartbeat_thread.join(timeout=0.3)

    try:
        result = process_document(
            input_path,
            log_callback=emit_log,
            progress_callback=emit_progress,
            cancel_check=cancel_event.is_set,
            options=options_payload,
            retain_result_data=False,
        )
        stop_heartbeat()
        safe_put({"type": "done", "output_dir": str(result.output_dir)})
    except ProcessingCancelled:
        stop_heartbeat()
        safe_put({
            "type": "cancelled",
            "job_dir": str(state.get("job_dir", "")),
        })
    except BaseException as exc:
        stop_heartbeat()
        safe_put({
            "type": "error",
            "message": str(exc) or exc.__class__.__name__,
            "details": traceback.format_exc(),
            "error_type": exc.__class__.__name__,
        })
    finally:
        stop_heartbeat()


# Pupster black/gold branding with a restrained, modern neutral workspace.
BG = "#F5F5F7"
CARD = "#FFFFFF"
CARD_BORDER = "#E5E5EA"
HEADER = "#101216"
HEADER_SOFT = "#1B1E24"
GOLD = "#F4B400"
GOLD_HOVER = "#D99F00"
TEXT = "#16181D"
MUTED = "#69707D"
SOFT = "#F2F2F7"
SOFT_HOVER = "#E5E5EA"
SUCCESS = "#14804A"
SUCCESS_BG = "#E8F5EE"
INFO = "#2563EB"
INFO_BG = "#EAF1FF"
ERROR = "#B42318"
ERROR_BG = "#FDECEC"
CANVAS_BG = "#24272D"
GRID_COLOURS = ("#F4B400", "#00A3FF", "#8B5CF6", "#10B981", "#F97316")
GRID_SOFT_COLOURS = ("#E9D89A", "#A9DDF5", "#C9B8F3", "#A7DDCC", "#F4C5A3")


_NUMERIC_CELL_RE = re.compile(
    r"^\s*[($-]?\$?\d[\d,]*(?:\.\d+)?%?\)?(?:\s+OD)?\s*$",
    re.IGNORECASE,
)


def _clean_display_value(value) -> str:
    """Convert a table value into a single-line display string."""
    if value is None:
        return ""
    text = str(value).replace("\r", " ").replace("\n", " ")
    return re.sub(r"\s+", " ", text).strip()


def _truncate_display_value(value: str, width: int) -> str:
    if len(value) <= width:
        return value
    if width <= 1:
        return value[:width]
    return value[: width - 1] + "…"


def _is_numeric_column(values: list[str]) -> bool:
    meaningful = [value for value in values if value.strip()]
    if not meaningful:
        return False
    numeric = sum(bool(_NUMERIC_CELL_RE.match(value)) for value in meaningful)
    return numeric / len(meaningful) >= 0.65


def format_dataframe_as_box_table(
    dataframe,
    *,
    max_column_width: int = 30,
    max_rows: int = 500,
) -> tuple[list[tuple[str, int | None, str]], bool]:
    """Return a readable Unicode table and row metadata for the text preview.

    Each returned tuple contains the rendered line, the associated dataframe row
    (or None for borders/headings), and a role used for colour formatting.
    """
    headers = [_clean_display_value(column) or "Column" for column in dataframe.columns]
    limited = dataframe.head(max_rows)
    rows = [
        [_clean_display_value(value) for value in row.tolist()]
        for _, row in limited.iterrows()
    ]
    if not headers:
        return [("No columns were exported for this table.", None, "note")], False

    numeric_columns: list[bool] = []
    widths: list[int] = []
    for column_index, header in enumerate(headers):
        values = [row[column_index] if column_index < len(row) else "" for row in rows]
        numeric_columns.append(_is_numeric_column(values))
        longest = max([len(header), *(len(value) for value in values)] or [len(header)])
        widths.append(max(4, min(max_column_width, longest)))

    def border(left: str, middle: str, right: str, fill: str = "─") -> str:
        return left + middle.join(fill * (width + 2) for width in widths) + right

    def render_row(values: list[str], *, header: bool = False) -> str:
        cells: list[str] = []
        for index, width in enumerate(widths):
            value = values[index] if index < len(values) else ""
            value = _truncate_display_value(value, width)
            if not header and numeric_columns[index]:
                cells.append(" " + value.rjust(width) + " ")
            else:
                cells.append(" " + value.ljust(width) + " ")
        return "│" + "│".join(cells) + "│"

    output: list[tuple[str, int | None, str]] = [
        (border("┌", "┬", "┐"), None, "border"),
        (render_row(headers, header=True), None, "header"),
        (border("├", "┼", "┤"), None, "border"),
    ]
    for row_index, values in enumerate(rows):
        output.append((render_row(values), row_index, "row"))
    output.append((border("└", "┴", "┘"), None, "border"))
    return output, len(dataframe) > max_rows


class ModernButton(tk.Canvas):
    """Rounded, Apple-style button rendered consistently on macOS Tk."""

    def __init__(
        self,
        parent,
        *,
        text: str,
        command,
        kind: str = "secondary",
        compact: bool = False,
        **kwargs,
    ) -> None:
        palettes = {
            "primary": (GOLD, "#112318", GOLD_HOVER),
            "secondary": ("#F2F3F5", "#112318", "#E6E8EB"),
            "dark": ("#FFFFFF", "#112318", "#ECEEF1"),
            "ghost": ("#FFFFFF", "#112318", "#F1F2F4"),
            "danger": (ERROR_BG, ERROR, "#FAD7D4"),
        }
        self._normal_bg, self._normal_fg, self._hover_bg = palettes[kind]
        self._disabled_bg = "#E8EAED"
        self._disabled_fg = "#112318"
        self._command = command
        self._text = text
        self._enabled = True
        self._compact = compact
        self._font = tkfont.Font(
            family="Helvetica Neue",
            size=10 if compact else 11,
            weight="bold" if kind == "primary" else "normal",
        )
        horizontal_padding = 13 if compact else 18
        self._height = 30 if compact else 40
        self._width = max(34, self._font.measure(text) + horizontal_padding * 2)
        self._radius = self._height // 2
        super().__init__(
            parent,
            width=self._width,
            height=self._height,
            bg=parent.cget("bg"),
            bd=0,
            highlightthickness=0,
            cursor="hand2",
            **kwargs,
        )
        self.bind("<Enter>", self._on_enter)
        self.bind("<Leave>", self._on_leave)
        self.bind("<Button-1>", self._on_click)
        self.bind("<Configure>", lambda _e: self._draw())
        self._draw()

    def _rounded_rectangle(self, x1, y1, x2, y2, radius, **options) -> None:
        radius = max(2, min(radius, (x2 - x1) / 2, (y2 - y1) / 2))
        points = [
            x1 + radius, y1,
            x2 - radius, y1,
            x2, y1,
            x2, y1 + radius,
            x2, y2 - radius,
            x2, y2,
            x2 - radius, y2,
            x1 + radius, y2,
            x1, y2,
            x1, y2 - radius,
            x1, y1 + radius,
            x1, y1,
        ]
        self.create_polygon(points, smooth=True, splinesteps=36, **options)

    def _draw(self, background: str | None = None) -> None:
        self.delete("all")
        bg = background or (self._normal_bg if self._enabled else self._disabled_bg)
        fg = self._normal_fg if self._enabled else self._disabled_fg
        width = max(self.winfo_width(), self._width)
        height = max(self.winfo_height(), self._height)
        self._rounded_rectangle(1, 1, width - 1, height - 1, self._radius, fill=bg, outline="")
        self.create_text(width / 2, height / 2, text=self._text, fill=fg, font=self._font)

    def _on_enter(self, _event=None) -> None:
        if self._enabled:
            self.configure(cursor="hand2")
            self._draw(self._hover_bg)

    def _on_leave(self, _event=None) -> None:
        self._draw()

    def _on_click(self, _event=None) -> None:
        if self._enabled and self._command:
            self._command()

    def set_enabled(self, enabled: bool) -> None:
        self._enabled = enabled
        self.configure(cursor="hand2" if enabled else "arrow")
        self._draw()

    def configure(self, cnf=None, **kwargs):  # type: ignore[override]
        if cnf:
            kwargs.update(cnf)
        if "text" in kwargs:
            self._text = str(kwargs.pop("text"))
            horizontal_padding = 13 if self._compact else 18
            self._width = max(34, self._font.measure(self._text) + horizontal_padding * 2)
            super().configure(width=self._width)
        result = super().configure(**kwargs)
        if hasattr(self, "_text"):
            self._draw()
        return result

    config = configure


class StatusPill(tk.Canvas):
    """Rounded status capsule that resizes safely when status text changes."""

    def __init__(
        self,
        parent,
        *,
        textvariable: tk.StringVar,
        fill: str = INFO_BG,
        foreground: str = INFO,
    ) -> None:
        self._textvariable = textvariable
        self._fill = fill
        self._foreground = foreground
        self._font = tkfont.Font(family="Helvetica Neue", size=9, weight="bold")
        self._height = 30
        self._padding_x = 13
        super().__init__(
            parent,
            height=self._height,
            width=90,
            bg=parent.cget("bg"),
            bd=0,
            highlightthickness=0,
        )
        self._trace_id = self._textvariable.trace_add("write", self._text_changed)
        self.bind("<Configure>", lambda _event: self._draw())
        self._resize_to_text()

    def _rounded_rectangle(self, x1, y1, x2, y2, radius, **options) -> None:
        radius = max(2, min(radius, (x2 - x1) / 2, (y2 - y1) / 2))
        points = [
            x1 + radius, y1,
            x2 - radius, y1,
            x2, y1,
            x2, y1 + radius,
            x2, y2 - radius,
            x2, y2,
            x2 - radius, y2,
            x1 + radius, y2,
            x1, y2,
            x1, y2 - radius,
            x1, y1 + radius,
            x1, y1,
        ]
        self.create_polygon(points, smooth=True, splinesteps=36, **options)

    def _resize_to_text(self) -> None:
        width = max(78, self._font.measure(self._textvariable.get()) + self._padding_x * 2)
        super().configure(width=width, height=self._height)
        self._draw()

    def _text_changed(self, *_args) -> None:
        self._resize_to_text()

    def set_palette(self, fill: str, foreground: str) -> None:
        self._fill = fill
        self._foreground = foreground
        self._draw()

    def _draw(self) -> None:
        self.delete("all")
        width = max(self.winfo_width(), int(self.cget("width")))
        height = max(self.winfo_height(), self._height)
        self._rounded_rectangle(
            1, 1, width - 1, height - 1, height // 2,
            fill=self._fill, outline="",
        )
        self.create_text(
            width / 2,
            height / 2,
            text=self._textvariable.get(),
            fill=self._foreground,
            font=self._font,
        )


class RoundedCard(tk.Canvas):
    """Canvas-backed card with genuinely rounded corners and an inner content frame."""

    def __init__(
        self,
        parent,
        *,
        fill: str = CARD,
        border: str = CARD_BORDER,
        radius: int = 18,
        inset: int = 8,
        **kwargs,
    ) -> None:
        super().__init__(
            parent,
            bg=parent.cget("bg"),
            bd=0,
            highlightthickness=0,
            **kwargs,
        )
        self._fill = fill
        self._border = border
        self._radius = radius
        self._inset = inset
        self.content = tk.Frame(self, bg=fill, bd=0, highlightthickness=0)
        self._content_window = self.create_window(
            inset, inset, anchor="nw", window=self.content
        )
        self.bind("<Configure>", self._redraw)

    def _rounded_rectangle(self, x1, y1, x2, y2, radius, **options) -> None:
        radius = max(2, min(radius, (x2 - x1) / 2, (y2 - y1) / 2))
        points = [
            x1 + radius, y1,
            x2 - radius, y1,
            x2, y1,
            x2, y1 + radius,
            x2, y2 - radius,
            x2, y2,
            x2 - radius, y2,
            x1 + radius, y2,
            x1, y2,
            x1, y2 - radius,
            x1, y1 + radius,
            x1, y1,
        ]
        self.create_polygon(points, smooth=True, splinesteps=36, **options)

    def _redraw(self, _event=None) -> None:
        width = max(self.winfo_width(), 10)
        height = max(self.winfo_height(), 10)
        self.delete("card-shape")
        # Very light lower shadow, then the white rounded surface.
        self._rounded_rectangle(
            2, 4, width - 2, height - 1, self._radius,
            fill="#E8E8ED", outline="", tags="card-shape"
        )
        self._rounded_rectangle(
            1, 1, width - 2, height - 4, self._radius,
            fill=self._fill, outline=self._border, width=1, tags="card-shape"
        )
        self.tag_lower("card-shape")
        self.coords(self._content_window, self._inset, self._inset)
        self.itemconfigure(
            self._content_window,
            width=max(1, width - self._inset * 2),
            height=max(1, height - self._inset * 2 - 3),
        )


class ToolTip:
    """Small delayed tooltip that stays out of the normal workflow."""

    def __init__(self, widget, text: str, *, delay_ms: int = 500) -> None:
        self.widget = widget
        self.text = text
        self.delay_ms = delay_ms
        self._after_id = None
        self._window = None
        widget.bind("<Enter>", self._schedule, add="+")
        widget.bind("<Leave>", self._hide, add="+")
        widget.bind("<ButtonPress>", self._hide, add="+")

    def _schedule(self, _event=None) -> None:
        self._cancel()
        self._after_id = self.widget.after(self.delay_ms, self._show)

    def _cancel(self) -> None:
        if self._after_id is not None:
            try:
                self.widget.after_cancel(self._after_id)
            except tk.TclError:
                pass
            self._after_id = None

    def _show(self) -> None:
        if self._window is not None or not self.text:
            return
        try:
            x = self.widget.winfo_rootx() + 14
            y = self.widget.winfo_rooty() + self.widget.winfo_height() + 8
        except tk.TclError:
            return
        window = tk.Toplevel(self.widget)
        window.wm_overrideredirect(True)
        try:
            window.wm_attributes("-topmost", True)
        except tk.TclError:
            pass
        window.configure(bg="#2B2E34")
        tk.Label(
            window,
            text=self.text,
            bg="#2B2E34",
            fg="#FFFFFF",
            font=("Helvetica Neue", 9),
            justify="left",
            wraplength=360,
            padx=10,
            pady=7,
        ).pack()
        window.wm_geometry(f"+{x}+{y}")
        self._window = window

    def _hide(self, _event=None) -> None:
        self._cancel()
        if self._window is not None:
            try:
                self._window.destroy()
            except tk.TclError:
                pass
            self._window = None


class PupsterOcrApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title(APP_TITLE)
        self.geometry("1580x940")
        self.minsize(1280, 760)
        self.configure(bg=BG)

        self.selected_path: Optional[Path] = None
        self.processed: Optional[ProcessedDocument] = None
        self.preview_page_paths: list[Path] = []
        self.preview_page_sizes: dict[int, tuple[float, float]] = {}
        self.current_page = 1
        self.zoom = 1.0
        self.grid_visible = True
        self._page_photo: Optional[ImageTk.PhotoImage] = None
        self._page_original: Optional[Image.Image] = None
        self._logo_photo: Optional[ImageTk.PhotoImage] = None
        self._busy = False
        self._selected_cell_tag: Optional[str] = None
        self._table_labels: list[str] = []
        self._active_tab_key = "csv"
        self._active_table_index: Optional[int] = None
        self._selected_dataframe_row: Optional[int] = None
        self._tree_items: list[str] = []
        self._syncing_selection = False
        self._worker_process: Optional[mp.Process] = None
        self._worker_queue = None
        self._worker_cancel_event = None
        self._cancel_force_after_id: Optional[str] = None
        self._active_job_dir: Optional[Path] = None
        self._cancel_requested = False
        self._processing_started_at: Optional[float] = None
        self._last_progress_percent = 0
        self._preferences = self._load_preferences()
        self._remember_options = bool(self._preferences.get("remember_processing_options", True))
        saved_options = self._preferences.get("processing_options") if self._remember_options else None
        self.processing_options = ProcessingOptions.from_dict(saved_options)
        saved_layout_version = self._preferences.get("layout_schema_version")
        saved_ratio = (
            self._preferences.get("splitter_ratio", DEFAULT_SPLITTER_RATIO)
            if saved_layout_version == LAYOUT_SCHEMA_VERSION
            else DEFAULT_SPLITTER_RATIO
        )
        self._splitter_ratio = self._validated_splitter_ratio(saved_ratio)
        self.workspace: Optional[tk.PanedWindow] = None
        self._source_page_count = 0
        self._space_pan_active = False
        self._canvas_pan_in_progress = False
        self._fit_mode = "page"

        self.file_name_var = tk.StringVar(value="No document selected")
        self.file_path_var = tk.StringVar(value="Choose a PDF or image to begin.")
        self.status_var = tk.StringVar(value="Ready")
        self.status_detail_var = tk.StringVar(
            value="Choose a document, review OCR options, then process locally."
        )
        self.page_var = tk.StringVar(value="Page 0 of 0")
        self.cell_info_var = tk.StringVar(value="Grid details will appear after processing.")
        self.table_var = tk.StringVar(value="No tables")
        self.pages_count_var = tk.StringVar(value="—")
        self.tables_count_var = tk.StringVar(value="—")
        self.cells_count_var = tk.StringVar(value="—")
        self.progress_percent_var = tk.StringVar(value="0%")
        self.progress_stage_var = tk.StringVar(value="Ready")
        self.options_summary_var = tk.StringVar(value=self._format_options_summary())

        # Create the permanent Desktop output structure as soon as the app opens.
        # This also covers a fresh installation on another Mac.
        self.output_folders = ensure_output_folders()

        self._configure_ttk()
        self._load_app_icon()
        self._build_ui()
        self._configure_file_open_events()
        self._bind_shortcuts()
        self.after(150, self._restore_splitter_position)
        self.after(600, self._restore_splitter_position)
        self.protocol("WM_DELETE_WINDOW", self._on_close)

    @staticmethod
    def _validated_splitter_ratio(value) -> float:
        try:
            ratio = float(value)
        except (TypeError, ValueError):
            return DEFAULT_SPLITTER_RATIO
        return max(0.35, min(0.75, ratio))

    def _load_preferences(self) -> dict:
        try:
            if PREFERENCES_PATH.exists():
                payload = json.loads(PREFERENCES_PATH.read_text(encoding="utf-8"))
                if isinstance(payload, dict):
                    return payload
        except (OSError, ValueError, TypeError):
            pass
        return {}

    def _save_preferences(self) -> None:
        payload = dict(self._preferences)
        payload["splitter_ratio"] = self._current_splitter_ratio()
        payload["layout_schema_version"] = LAYOUT_SCHEMA_VERSION
        payload["remember_processing_options"] = bool(self._remember_options)
        if self._remember_options:
            payload["processing_options"] = self.processing_options.to_dict()
        else:
            payload.pop("processing_options", None)
        try:
            PREFERENCES_PATH.parent.mkdir(parents=True, exist_ok=True)
            temporary = PREFERENCES_PATH.with_suffix(".tmp")
            temporary.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            temporary.replace(PREFERENCES_PATH)
            self._preferences = payload
        except OSError:
            # Preference saving must never block OCR or closing the application.
            pass

    def _current_splitter_ratio(self) -> float:
        if self.workspace is None:
            return self._splitter_ratio
        try:
            width = self.workspace.winfo_width()
            if width > 1:
                x, _ = self.workspace.sash_coord(0)
                return self._validated_splitter_ratio(x / width)
        except (tk.TclError, IndexError):
            pass
        return self._splitter_ratio

    def _restore_splitter_position(self) -> None:
        if self.workspace is None:
            return
        try:
            self.update_idletasks()
            width = max(1, self.workspace.winfo_width())
            self.workspace.sash_place(0, int(width * self._splitter_ratio), 0)
        except (tk.TclError, IndexError):
            pass

    def _remember_splitter_position(self, _event=None) -> None:
        self._splitter_ratio = self._current_splitter_ratio()
        self._save_preferences()

    def _reset_splitter_position(self, _event=None) -> str:
        self._splitter_ratio = DEFAULT_SPLITTER_RATIO
        self._restore_splitter_position()
        self._save_preferences()
        return "break"

    @staticmethod
    def _external_path(value: str | os.PathLike) -> Path:
        text = str(value).strip()
        if text.startswith("file://"):
            parsed = urlparse(text)
            text = unquote(parsed.path)
        return Path(text).expanduser()

    @staticmethod
    def _is_supported_document(path: Path) -> bool:
        return path.is_file() and path.suffix.lower() in SUPPORTED_EXTENSIONS

    def _handle_external_paths(self, values, *, source: str) -> None:
        paths = [self._external_path(value) for value in values if str(value).strip()]
        if not paths:
            return
        if len(paths) != 1:
            messagebox.showinfo(
                "One document at a time",
                "Pupster OCR Studio does not use a processing queue. Drop or open one document at a time.",
                parent=self,
            )
            return
        path = paths[0]
        if not self._is_supported_document(path):
            messagebox.showerror(
                "Unsupported document",
                "Use a PDF, PNG, JPG, JPEG, TIFF, BMP, or WEBP file.",
                parent=self,
            )
            return
        self._load_document_path(path, source=source)

    def _clear_source_preview_cache(self) -> None:
        try:
            if PREVIEW_CACHE_DIR.exists():
                for item in PREVIEW_CACHE_DIR.iterdir():
                    if item.is_file():
                        item.unlink(missing_ok=True)
        except OSError:
            pass

    def _load_source_preview(self, path: Path) -> None:
        """Show a lightweight first-page preview without starting OCR.

        PDF previewing renders only the first page at screen resolution. The
        processing worker still performs the single full-quality selected-page
        render used for OCR and final outputs.
        """
        self._clear_source_preview_cache()
        preview_path = PREVIEW_CACHE_DIR / "current-document-preview.png"
        page_count = 1

        try:
            PREVIEW_CACHE_DIR.mkdir(parents=True, exist_ok=True)
            if path.suffix.lower() == ".pdf":
                import fitz

                with fitz.open(str(path)) as document:
                    if document.needs_pass:
                        raise ValueError("This PDF is password protected.")
                    page_count = max(1, int(document.page_count))
                    page = document.load_page(0)
                    page_rect = page.rect
                    longest_side = max(float(page_rect.width), float(page_rect.height), 1.0)
                    scale = max(0.75, min(2.0, 1800.0 / longest_side))
                    pixmap = page.get_pixmap(
                        matrix=fitz.Matrix(scale, scale),
                        alpha=False,
                        colorspace=fitz.csRGB,
                    )
                    pixmap.save(str(preview_path))
            else:
                with Image.open(path) as image:
                    page_count = max(1, int(getattr(image, "n_frames", 1)))
                    try:
                        image.seek(0)
                    except EOFError:
                        pass
                    preview = image.convert("RGB")
                    preview.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
                    preview.save(preview_path, "PNG", optimize=True)
                    preview.close()

            with Image.open(preview_path) as image:
                size = (float(image.width), float(image.height))
            self._source_page_count = page_count
            self.preview_page_paths = [preview_path]
            self.preview_page_sizes = {1: size}
            self.current_page = 1
            self.pages_count_var.set(str(page_count))
            self._display_current_page(fit=True)
            self.page_var.set(f"Preview 1 of {page_count}")
            self.cell_info_var.set(
                "Source preview loaded. Processing will add the detected cell grid."
            )
        except Exception as exc:
            self._source_page_count = 0
            self.preview_page_paths = []
            self.preview_page_sizes = {}
            self.canvas.delete("all")
            self.page_var.set("Page 0 of 0")
            self.cell_info_var.set("Preview unavailable. The document can still be processed.")
            self._set_status(
                "Ready to process",
                f"The document is selected, but its preview could not be created: {exc}",
                "warning",
            )

    def _load_document_path(self, path: Path, *, source: str = "chooser") -> None:
        path = path.expanduser().resolve()
        if not self._is_supported_document(path):
            messagebox.showerror(
                "Unsupported document",
                "Use a PDF, PNG, JPG, JPEG, TIFF, BMP, or WEBP file.",
                parent=self,
            )
            return
        if self._busy:
            messagebox.showinfo(
                "Processing in progress",
                "Cancel or finish the current document before loading another one.",
                parent=self,
            )
            return
        if self.selected_path is not None and path == self.selected_path:
            self._set_status(
                "Document already loaded",
                "This document is already selected. Click Process document when ready.",
                "info",
            )
            return
        if self.selected_path is not None:
            replace = messagebox.askyesno(
                "Replace current document?",
                f"Current:\n{self.selected_path.name}\n\nNew:\n{path.name}\n\nReplace the current document?",
                parent=self,
            )
            if not replace:
                return

        self.selected_path = path
        self.file_name_var.set(path.name)
        self.file_path_var.set(str(path))
        self.processed = None
        self.preview_page_paths = []
        self.preview_page_sizes = {}
        self.current_page = 1
        self.zoom = 1.0
        self._fit_mode = "page"
        self.open_button.set_enabled(False)
        self._clear_result_panels()
        self.pages_count_var.set("—")
        self.process_button.set_enabled(True)
        self._set_progress(0, "Ready")
        self._set_status(
            "Ready to process",
            "Click Process document to render the selected pages once and begin local OCR.",
            "info",
        )
        self._update_window_title()
        self._load_source_preview(path)
        self._append_log(f"Selected via {source}: {path}")

    def _update_window_title(self) -> None:
        if self.selected_path is None:
            self.title(APP_TITLE)
        else:
            self.title(f"Pupster OCR Studio — {self.selected_path.name}")

    def _configure_file_open_events(self) -> None:
        if sys.platform != "darwin":
            return
        try:
            self.createcommand("::tk::mac::OpenDocument", self._mac_open_document)
        except tk.TclError:
            pass

    def _mac_open_document(self, *paths) -> None:
        self.after(0, lambda: self._handle_external_paths(paths, source="Finder"))

    def _bind_shortcuts(self) -> None:
        modifier = "Command" if sys.platform == "darwin" else "Control"
        self.bind_all(f"<{modifier}-o>", lambda _event: self.choose_document())
        self.bind_all(f"<{modifier}-comma>", lambda _event: self.show_processing_options())
        self.bind_all(f"<{modifier}-0>", lambda _event: self.zoom_actual())
        self.bind_all(f"<{modifier}-1>", lambda _event: self.fit_page())
        self.bind_all(f"<{modifier}-2>", lambda _event: self.fit_width())
        self.bind_all(f"<{modifier}-plus>", lambda _event: self.zoom_in())
        self.bind_all(f"<{modifier}-equal>", lambda _event: self.zoom_in())
        self.bind_all(f"<{modifier}-minus>", lambda _event: self.zoom_out())

    def _configure_ttk(self) -> None:
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass

        style.configure(
            "Modern.Horizontal.TProgressbar",
            troughcolor="#E5E7EB",
            background=GOLD,
            bordercolor="#E5E7EB",
            lightcolor=GOLD,
            darkcolor=GOLD,
            thickness=5,
        )
        style.configure(
            "Modern.Treeview",
            background=CARD,
            fieldbackground=CARD,
            foreground=TEXT,
            rowheight=31,
            borderwidth=0,
            relief="flat",
            font=("Helvetica Neue", 11),
        )
        style.map(
            "Modern.Treeview",
            background=[("selected", "#FFF4CC")],
            foreground=[("selected", TEXT)],
        )
        style.configure(
            "Modern.Treeview.Heading",
            background="#F7F8FA",
            foreground="#3F4652",
            borderwidth=0,
            relief="flat",
            font=("Helvetica Neue", 10, "bold"),
            padding=(8, 8),
        )
        style.map("Modern.Treeview.Heading", background=[("active", "#ECEFF3")])
        style.configure(
            "Modern.TCombobox",
            fieldbackground=CARD,
            background=CARD,
            foreground=TEXT,
            bordercolor=CARD_BORDER,
            arrowcolor=TEXT,
            padding=6,
        )
        style.configure(
            "Modern.Vertical.TScrollbar",
            background="#D7DBE1",
            troughcolor="#F1F2F4",
            bordercolor="#F1F2F4",
            arrowcolor="#5D6470",
        )
        style.configure(
            "Modern.Horizontal.TScrollbar",
            background="#D7DBE1",
            troughcolor="#F1F2F4",
            bordercolor="#F1F2F4",
            arrowcolor="#5D6470",
        )

    def _load_app_icon(self) -> None:
        logo_path = APP_ROOT / "assets" / "pupster-logo.png"
        if not logo_path.exists():
            return
        try:
            with Image.open(logo_path) as logo:
                header_logo = logo.convert("RGBA").resize((58, 58), Image.Resampling.LANCZOS)
                self._logo_photo = ImageTk.PhotoImage(header_logo)
                icon = logo.convert("RGBA").resize((128, 128), Image.Resampling.LANCZOS)
                self._icon_photo = ImageTk.PhotoImage(icon)
                self.iconphoto(True, self._icon_photo)
        except Exception:
            self._logo_photo = None

    @staticmethod
    def _card(parent, **pack_options) -> RoundedCard:
        card = RoundedCard(parent)
        if pack_options:
            card.pack(**pack_options)
        return card


    def _build_ui(self) -> None:
        self._build_header()
        self._build_file_strip()
        self._build_workspace()

    def _build_header(self) -> None:
        header = tk.Frame(self, bg=HEADER, height=104)
        header.pack(fill="x")
        header.pack_propagate(False)

        identity = tk.Frame(header, bg=HEADER)
        identity.pack(side="left", fill="y", padx=(22, 12))
        if self._logo_photo is not None:
            tk.Label(identity, image=self._logo_photo, bg=HEADER, bd=0).pack(
                side="left", pady=18, padx=(0, 14)
            )

        title_block = tk.Frame(identity, bg=HEADER)
        title_block.pack(side="left", pady=17)
        title_line = tk.Frame(title_block, bg=HEADER)
        title_line.pack(anchor="w")
        tk.Label(
            title_line,
            text="Pupster OCR Studio",
            bg=HEADER,
            fg="#FFFFFF",
            font=("Helvetica Neue", 21, "bold"),
        ).pack(side="left")
        tk.Label(
            title_line,
            text="VERSION 1.0.4",
            bg="#3A2E05",
            fg="#FFD65A",
            font=("Helvetica Neue", 9, "bold"),
            padx=9,
            pady=4,
        ).pack(side="left", padx=(12, 0), pady=(2, 0))
        tk.Label(
            title_block,
            text="Local OCR, scan cleanup, page control and structured exports",
            bg=HEADER,
            fg="#B8BEC8",
            font=("Helvetica Neue", 10),
        ).pack(anchor="w", pady=(4, 0))

        actions = tk.Frame(header, bg=HEADER)
        actions.pack(side="right", fill="y", padx=22)
        self.open_button = ModernButton(
            actions,
            text="Open output",
            command=self.open_output_folder,
            kind="dark",
        )
        self.open_button.pack(side="right", pady=32)
        self.open_button.set_enabled(False)
        self.process_button = ModernButton(
            actions,
            text="Process document",
            command=self.start_processing,
            kind="primary",
        )
        self.process_button.pack(side="right", padx=(0, 10), pady=32)
        self.process_button.set_enabled(False)
        self.cancel_button = ModernButton(
            actions,
            text="Cancel",
            command=self.cancel_processing,
            kind="secondary",
        )
        self.cancel_button.pack(side="right", padx=(0, 10), pady=32)
        self.cancel_button.set_enabled(False)
        self.choose_button = ModernButton(
            actions,
            text="Choose document",
            command=self.choose_document,
            kind="dark",
        )
        self.choose_button.pack(side="right", padx=(0, 10), pady=32)
        self.options_button = ModernButton(
            actions,
            text="OCR options",
            command=self.show_processing_options,
            kind="dark",
        )
        self.options_button.pack(side="right", padx=(0, 10), pady=32)

    def _build_file_strip(self) -> None:
        """Build a three-row document/status card with no overlapping controls."""
        wrapper = tk.Frame(self, bg=BG)
        wrapper.pack(fill="x", padx=20, pady=(18, 14))

        card_shell = self._card(wrapper, fill="x")
        # The earlier prototype constrained this card to 82px, which caused the
        # status message to overlap and clip. Beta uses a taller, fixed minimum
        # with each item on its own row.
        card_shell.configure(height=146)
        card_shell.pack_propagate(False)
        card = card_shell.content
        card.grid_columnconfigure(0, weight=1)

        top_row = tk.Frame(card, bg=CARD)
        top_row.grid(row=0, column=0, sticky="ew", padx=16, pady=(10, 0))
        top_row.grid_columnconfigure(0, weight=1)

        self.file_name_label = tk.Label(
            top_row,
            textvariable=self.file_name_var,
            bg=CARD,
            fg=TEXT,
            font=("Helvetica Neue", 12, "bold"),
            anchor="w",
            justify="left",
        )
        self.file_name_label.grid(row=0, column=0, sticky="ew", padx=(0, 14))

        self.status_chip = StatusPill(
            top_row,
            textvariable=self.status_var,
            fill=INFO_BG,
            foreground=INFO,
        )
        self.status_chip.grid(row=0, column=1, sticky="e")

        self.file_path_label = tk.Label(
            card,
            textvariable=self.file_path_var,
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
            anchor="w",
            justify="left",
        )
        self.file_path_label.grid(
            row=1, column=0, sticky="ew", padx=16, pady=(5, 0)
        )

        self.status_detail_label = tk.Label(
            card,
            textvariable=self.status_detail_var,
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
            anchor="w",
            justify="left",
        )
        self.options_summary_label = tk.Label(
            card,
            textvariable=self.options_summary_var,
            bg=CARD,
            fg="#4F5968",
            font=("Helvetica Neue", 8, "bold"),
            anchor="w",
            justify="left",
        )
        self.options_summary_label.grid(
            row=2, column=0, sticky="ew", padx=16, pady=(5, 0)
        )

        self.status_detail_label.grid(
            row=3, column=0, sticky="ew", padx=16, pady=(5, 10)
        )

        def resize_text(event) -> None:
            wrap = max(320, event.width - 36)
            self.file_name_label.configure(wraplength=wrap - 130)
            self.file_path_label.configure(wraplength=wrap)
            self.options_summary_label.configure(wraplength=wrap)
            self.status_detail_label.configure(wraplength=wrap)

        card.bind("<Configure>", resize_text)

        progress_row = tk.Frame(wrapper, bg=BG)
        progress_row.pack(fill="x", pady=(7, 0))
        self.progress = ttk.Progressbar(
            progress_row,
            mode="determinate",
            maximum=100,
            value=0,
            style="Modern.Horizontal.TProgressbar",
        )
        self.progress.pack(side="left", fill="x", expand=True)
        tk.Label(
            progress_row,
            textvariable=self.progress_stage_var,
            bg=BG,
            fg=MUTED,
            font=("Helvetica Neue", 8),
            anchor="e",
        ).pack(side="left", padx=(10, 6))
        tk.Label(
            progress_row,
            textvariable=self.progress_percent_var,
            bg=BG,
            fg=TEXT,
            font=("Helvetica Neue", 8, "bold"),
            width=4,
            anchor="e",
        ).pack(side="right")

    def _build_workspace(self) -> None:
        """Two-column workspace with Document and Extraction results top-aligned."""
        workspace = tk.PanedWindow(
            self,
            orient="horizontal",
            bg=BG,
            bd=0,
            relief="flat",
            sashwidth=10,
            sashrelief="flat",
            showhandle=False,
        )
        self.workspace = workspace
        workspace.pack(fill="both", expand=True, padx=18, pady=(0, 18))

        left_shell = self._card(workspace)
        right_shell = self._card(workspace)
        workspace.add(left_shell, minsize=620, stretch="always")
        workspace.add(right_shell, minsize=500, stretch="always")
        workspace.bind("<ButtonRelease-1>", self._remember_splitter_position, add="+")
        workspace.bind("<Double-Button-1>", self._reset_splitter_position, add="+")

        # Both cards are created in the same PanedWindow row, so their top edges
        # remain level at every supported window size.
        self._build_document_card(left_shell.content)
        self._build_results_card(right_shell.content)

    def _section_heading(self, parent, title: str, subtitle: str) -> tk.Frame:
        row = tk.Frame(parent, bg=CARD)
        row.pack(fill="x", padx=16, pady=(15, 10))
        text = tk.Frame(row, bg=CARD)
        text.pack(side="left")
        tk.Label(
            text,
            text=title,
            bg=CARD,
            fg=TEXT,
            font=("Helvetica Neue", 14, "bold"),
        ).pack(anchor="w")
        tk.Label(
            text,
            text=subtitle,
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
        ).pack(anchor="w", pady=(2, 0))
        return row

    def _build_document_card(self, parent) -> None:
        self._section_heading(
            parent,
            "Document",
            "Detected cells are drawn directly over the original page.",
        )

        # The document controls used to share the heading row. At the preferred
        # 40/60 workspace split, that row could become narrower than the full
        # toolbar and clip buttons. Keep every control visible by placing the
        # toolbar on its own responsive row and wrapping only when required.
        toolbar = tk.Frame(parent, bg=CARD)
        toolbar.pack(fill="x", padx=16, pady=(0, 10))
        nav_controls = tk.Frame(toolbar, bg=CARD)
        zoom_controls = tk.Frame(toolbar, bg=CARD)

        ModernButton(nav_controls, text="‹", command=self.previous_page, kind="ghost", compact=True).pack(side="left")
        tk.Label(
            nav_controls,
            textvariable=self.page_var,
            bg=CARD,
            fg=MUTED,
            width=12,
            font=("Helvetica Neue", 10, "bold"),
        ).pack(side="left", padx=4)
        ModernButton(nav_controls, text="›", command=self.next_page, kind="ghost", compact=True).pack(side="left")

        ModernButton(zoom_controls, text="Fit page", command=self.fit_page, kind="secondary", compact=True).pack(side="left")
        ModernButton(zoom_controls, text="Fit width", command=self.fit_width, kind="secondary", compact=True).pack(side="left", padx=(5, 0))
        ModernButton(zoom_controls, text="100%", command=self.zoom_actual, kind="secondary", compact=True).pack(side="left", padx=(5, 0))
        ModernButton(zoom_controls, text="−", command=self.zoom_out, kind="secondary", compact=True).pack(side="left", padx=(5, 0))
        ModernButton(zoom_controls, text="+", command=self.zoom_in, kind="secondary", compact=True).pack(side="left", padx=(5, 0))
        self.grid_button = ModernButton(
            zoom_controls,
            text="Hide grid",
            command=self.toggle_grid,
            kind="secondary",
            compact=True,
        )
        self.grid_button.pack(side="left", padx=(5, 0))

        self._document_toolbar = toolbar
        self._document_nav_controls = nav_controls
        self._document_zoom_controls = zoom_controls
        self._document_toolbar_wrapped: Optional[bool] = None
        toolbar.bind("<Configure>", self._layout_document_toolbar, add="+")
        self.after_idle(self._layout_document_toolbar)

        canvas_shell = tk.Frame(parent, bg=CANVAS_BG, bd=0)
        canvas_shell.pack(fill="both", expand=True, padx=16, pady=(0, 10))
        self.canvas = tk.Canvas(canvas_shell, bg=CANVAS_BG, highlightthickness=0, bd=0)
        hscroll = ttk.Scrollbar(
            canvas_shell,
            orient="horizontal",
            command=self.canvas.xview,
            style="Modern.Horizontal.TScrollbar",
        )
        vscroll = ttk.Scrollbar(
            canvas_shell,
            orient="vertical",
            command=self.canvas.yview,
            style="Modern.Vertical.TScrollbar",
        )
        self.canvas.configure(xscrollcommand=hscroll.set, yscrollcommand=vscroll.set)
        self.canvas.bind("<MouseWheel>", self._on_canvas_mousewheel, add="+")
        self.canvas.bind("<Button-4>", self._on_canvas_wheel_up, add="+")
        self.canvas.bind("<Button-5>", self._on_canvas_wheel_down, add="+")
        self.canvas.bind("<Double-Button-1>", self._toggle_actual_fit, add="+")
        self.canvas.bind("<ButtonPress-2>", self._begin_canvas_pan, add="+")
        self.canvas.bind("<B2-Motion>", self._drag_canvas_pan, add="+")
        self.canvas.bind("<ButtonRelease-2>", self._end_canvas_pan, add="+")
        self.canvas.bind("<KeyPress-space>", self._space_pan_on, add="+")
        self.canvas.bind("<KeyRelease-space>", self._space_pan_off, add="+")
        self.canvas.bind("<ButtonPress-1>", self._space_pan_press, add="+")
        self.canvas.bind("<B1-Motion>", self._space_pan_drag, add="+")
        self.canvas.bind("<ButtonRelease-1>", self._space_pan_release, add="+")
        self.canvas.bind("<Enter>", lambda _event: self.canvas.focus_set(), add="+")
        self.canvas.grid(row=0, column=0, sticky="nsew")
        vscroll.grid(row=0, column=1, sticky="ns")
        hscroll.grid(row=1, column=0, sticky="ew")
        canvas_shell.rowconfigure(0, weight=1)
        canvas_shell.columnconfigure(0, weight=1)

        info = tk.Frame(parent, bg="#FFF9E6")
        info.pack(fill="x", padx=16, pady=(0, 16))
        tk.Label(
            info,
            text="GRID",
            bg="#FFF0B3",
            fg="#7A5600",
            font=("Helvetica Neue", 8, "bold"),
            padx=8,
            pady=5,
        ).pack(side="left", padx=7, pady=7)
        tk.Label(
            info,
            textvariable=self.cell_info_var,
            bg="#FFF9E6",
            fg="#5E4A0B",
            font=("Helvetica Neue", 9),
            anchor="w",
            justify="left",
        ).pack(side="left", fill="x", expand=True, padx=(0, 9), pady=8)

    def _layout_document_toolbar(self, event=None) -> None:
        """Keep every document control visible as the splitter is moved."""
        toolbar = getattr(self, "_document_toolbar", None)
        nav_controls = getattr(self, "_document_nav_controls", None)
        zoom_controls = getattr(self, "_document_zoom_controls", None)
        if toolbar is None or nav_controls is None or zoom_controls is None:
            return

        try:
            toolbar.update_idletasks()
            available = int(getattr(event, "width", 0) or toolbar.winfo_width())
            required = nav_controls.winfo_reqwidth() + zoom_controls.winfo_reqwidth() + 18
        except tk.TclError:
            return

        wrapped = available < required
        if wrapped == self._document_toolbar_wrapped:
            return

        nav_controls.grid_forget()
        zoom_controls.grid_forget()
        toolbar.grid_columnconfigure(0, weight=1)
        toolbar.grid_columnconfigure(1, weight=0)

        if wrapped:
            nav_controls.grid(row=0, column=0, columnspan=2, sticky="w")
            zoom_controls.grid(row=1, column=0, columnspan=2, sticky="w", pady=(7, 0))
        else:
            nav_controls.grid(row=0, column=0, sticky="w")
            zoom_controls.grid(row=0, column=1, sticky="e")

        self._document_toolbar_wrapped = wrapped

    def _build_results_card(self, parent) -> None:
        heading = self._section_heading(
            parent,
            "Extraction results",
            "Select a detected table to keep the page, CSV and aligned text in sync.",
        )
        result_actions = tk.Frame(heading, bg=CARD)
        result_actions.pack(side="right")
        self.open_text_button = ModernButton(
            result_actions,
            text="Open text",
            command=self.open_extracted_text,
            kind="secondary",
            compact=True,
        )
        self.open_text_button.pack(side="right")
        self.open_text_button.set_enabled(False)
        self.open_csv_button = ModernButton(
            result_actions,
            text="Open CSV",
            command=self.open_selected_csv,
            kind="secondary",
            compact=True,
        )
        self.open_csv_button.pack(side="right", padx=(0, 6))
        self.open_csv_button.set_enabled(False)
        stats = tk.Frame(parent, bg=CARD)
        stats.pack(fill="x", padx=16, pady=(0, 8))
        self._stat_card(stats, "Pages", self.pages_count_var).pack(side="left", fill="x", expand=True)
        self._stat_card(stats, "Tables", self.tables_count_var).pack(side="left", fill="x", expand=True, padx=8)
        self._stat_card(stats, "Grid cells", self.cells_count_var).pack(side="left", fill="x", expand=True)

        self.tab_bar = tk.Frame(parent, bg="#F2F2F7", padx=4, pady=4)
        self.tab_bar.pack(fill="x", padx=16)
        self.tab_buttons: dict[str, tk.Button] = {}
        for key, label in (("csv", "CSV preview"), ("text", "Extracted text")):
            button = tk.Button(
                self.tab_bar,
                text=label,
                command=lambda selected=key: self._set_active_tab(selected),
                bg="#F2F2F7",
                fg=MUTED,
                activebackground=CARD,
                activeforeground=TEXT,
                relief="flat",
                bd=0,
                highlightthickness=0,
                cursor="hand2",
                font=("Helvetica Neue", 10, "bold"),
                padx=14,
                pady=9,
            )
            button.pack(side="left")
            self.tab_buttons[key] = button

        self.tab_host = tk.Frame(parent, bg=CARD)
        self.tab_host.pack(fill="both", expand=True, padx=16, pady=(0, 16))
        self.tab_frames: dict[str, tk.Frame] = {}
        self._build_csv_tab()
        self._build_text_tab()
        self._set_active_tab("csv")

    def _stat_card(self, parent, label: str, variable: tk.StringVar) -> RoundedCard:
        # Compact summary capsules keep the table area large, including for
        # substantial documents such as the tested 69-page file.
        shell = RoundedCard(
            parent,
            fill="#F8F9FB",
            border="#ECECF0",
            radius=13,
            inset=5,
            width=125,
            height=48,
        )
        card = shell.content
        tk.Label(
            card,
            textvariable=variable,
            bg="#F8F9FB",
            fg=TEXT,
            font=("Helvetica Neue", 16, "bold"),
        ).pack(side="left", padx=(8, 5), pady=4)
        tk.Label(
            card,
            text=label.upper(),
            bg="#F8F9FB",
            fg=MUTED,
            font=("Helvetica Neue", 7, "bold"),
        ).pack(side="left", padx=(0, 8), pady=4)
        return shell

    def _build_csv_tab(self) -> None:
        frame = tk.Frame(self.tab_host, bg=CARD)
        self.tab_frames["csv"] = frame

        toolbar = tk.Frame(frame, bg=CARD)
        toolbar.pack(fill="x", pady=(12, 8))
        tk.Label(
            toolbar,
            text="Detected table",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9, "bold"),
        ).pack(side="left")
        self.table_combo = ttk.Combobox(
            toolbar,
            textvariable=self.table_var,
            state="readonly",
            width=34,
            style="Modern.TCombobox",
        )
        self.table_combo.pack(side="left", padx=(8, 0))
        self.table_combo.bind("<<ComboboxSelected>>", self._table_changed)

        tree_shell = tk.Frame(frame, bg=CARD, highlightthickness=1, highlightbackground=CARD_BORDER)
        tree_shell.pack(fill="both", expand=True)
        self.tree = ttk.Treeview(tree_shell, show="headings", style="Modern.Treeview")
        tree_x = ttk.Scrollbar(
            tree_shell,
            orient="horizontal",
            command=self.tree.xview,
            style="Modern.Horizontal.TScrollbar",
        )
        tree_y = ttk.Scrollbar(
            tree_shell,
            orient="vertical",
            command=self.tree.yview,
            style="Modern.Vertical.TScrollbar",
        )
        self.tree.configure(xscrollcommand=tree_x.set, yscrollcommand=tree_y.set)
        self.tree.bind("<<TreeviewSelect>>", self._tree_row_selected)
        self.tree.grid(row=0, column=0, sticky="nsew")
        tree_y.grid(row=0, column=1, sticky="ns")
        tree_x.grid(row=1, column=0, sticky="ew")
        tree_shell.rowconfigure(0, weight=1)
        tree_shell.columnconfigure(0, weight=1)

        self.csv_note = tk.Label(
            frame,
            text="No document processed.",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
            anchor="w",
        )
        self.csv_note.pack(fill="x", pady=(8, 0))

    def _build_text_tab(self) -> None:
        frame = tk.Frame(self.tab_host, bg=CARD)
        self.tab_frames["text"] = frame

        note = tk.Label(
            frame,
            text="OCR text is shown first. Detected tables are rebuilt below with fixed, aligned columns.",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
            anchor="w",
        )
        note.pack(fill="x", pady=(10, 7))

        shell = tk.Frame(frame, bg=CARD, highlightthickness=1, highlightbackground=CARD_BORDER)
        shell.pack(fill="both", expand=True)
        self.text_box = tk.Text(
            shell,
            wrap="none",
            bg="#FBFBFC",
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            bd=0,
            padx=14,
            pady=14,
            font=("Menlo", 10),
        )
        text_y = ttk.Scrollbar(
            shell,
            orient="vertical",
            command=self.text_box.yview,
            style="Modern.Vertical.TScrollbar",
        )
        text_x = ttk.Scrollbar(
            shell,
            orient="horizontal",
            command=self.text_box.xview,
            style="Modern.Horizontal.TScrollbar",
        )
        self.text_box.configure(yscrollcommand=text_y.set, xscrollcommand=text_x.set)
        self.text_box.bind("<KeyPress>", self._prevent_text_edit)
        self.text_box.bind("<<Paste>>", lambda _event: "break")
        self.text_box.bind("<<Cut>>", lambda _event: "break")
        self.text_box.grid(row=0, column=0, sticky="nsew")
        text_y.grid(row=0, column=1, sticky="ns")
        text_x.grid(row=1, column=0, sticky="ew")
        shell.rowconfigure(0, weight=1)
        shell.columnconfigure(0, weight=1)

        self.text_box.tag_configure(
            "section_heading",
            foreground="#1D4ED8",
            font=("Menlo", 11, "bold"),
            spacing1=8,
            spacing3=5,
        )
        self.text_box.tag_configure(
            "document_heading",
            foreground="#1D4ED8",
            font=("Menlo", 10, "bold"),
            spacing1=4,
            spacing3=2,
        )
        self.text_box.tag_configure("metadata", foreground=MUTED)
        self.text_box.tag_configure(
            "warning",
            foreground="#7A5600",
            background="#FFF7D6",
        )
        self.text_box.tag_configure("table_border", foreground="#8A8F99")
        self.text_box.tag_configure(
            "table_header",
            foreground="#112318",
            background="#EEF2F7",
            font=("Menlo", 10, "bold"),
        )
        self.text_box.tag_configure("table_row", foreground=TEXT)
        self.text_box.tag_configure("table_note", foreground=MUTED)
        self.text_box.tag_configure("selected_table", background="#FFF8DC")
        self.text_box.tag_configure("selected_row", background="#FFE8A3")
        self.text_box.tag_raise("selected_table")
        self.text_box.tag_raise("selected_row")

    def _prevent_text_edit(self, event) -> str | None:
        """Keep the review pane read-only while preserving navigation and copy."""
        navigation = {
            "Left", "Right", "Up", "Down", "Prior", "Next",
            "Home", "End", "Shift_L", "Shift_R", "Control_L", "Control_R",
            "Command", "Meta_L", "Meta_R",
        }
        if event.keysym in navigation:
            return None
        command_or_control = bool(event.state & 0x0004 or event.state & 0x0008)
        if command_or_control and event.keysym.lower() in {"a", "c"}:
            return None
        return "break"

    def _set_active_tab(self, key: str) -> None:
        self._active_tab_key = key
        for frame in self.tab_frames.values():
            frame.pack_forget()
        self.tab_frames[key].pack(fill="both", expand=True)
        for name, button in self.tab_buttons.items():
            active = name == key
            button.configure(
                bg=CARD if active else "#F2F2F7",
                fg=TEXT if active else MUTED,
            )
        if key == "text" and self._active_table_index is not None:
            self._highlight_text_table(
                self._active_table_index,
                self._selected_dataframe_row,
                scroll=True,
            )

    def _set_status(self, title: str, detail: str, tone: str = "info") -> None:
        palettes = {
            "info": (INFO_BG, INFO),
            "success": (SUCCESS_BG, SUCCESS),
            "error": (ERROR_BG, ERROR),
            "working": ("#FFF4CC", "#7A5600"),
        }
        bg, fg = palettes[tone]
        self.status_var.set(title)
        self.status_detail_var.set(detail)
        self.status_chip.set_palette(bg, fg)

    def _format_options_summary(self, options: Optional[ProcessingOptions] = None) -> str:
        selected = options or getattr(self, "processing_options", ProcessingOptions())
        outputs = []
        if selected.export_markdown:
            outputs.append("MD")
        if selected.export_text:
            outputs.append("TXT")
        if selected.export_json:
            outputs.append("JSON")
        if selected.export_csv:
            outputs.append("CSV")
        if selected.export_searchable_pdf:
            outputs.append("SEARCHABLE PDF")
        tables = "tables on" if selected.extract_tables else "tables off"
        cleanup = "scan cleanup on" if selected.scan_cleanup else "scan cleanup off"
        blanks = "blank-page removal on" if selected.remove_blank_pages else "blank pages kept"
        return (
            f"Pages: {selected.page_selection}  ·  {selected.ocr_language}  ·  {tables}  ·  "
            f"{cleanup}  ·  {blanks}  ·  Outputs: {', '.join(outputs) or 'none'}"
        )

    def show_processing_options(self) -> None:
        if self._busy:
            return

        dialog = tk.Toplevel(self)
        dialog.title("OCR options — Pupster OCR Studio")
        dialog.configure(bg=BG)
        dialog.geometry("680x690")
        dialog.minsize(630, 640)
        dialog.transient(self)
        dialog.grab_set()

        selected = self.processing_options
        page_var = tk.StringVar(value=selected.page_selection)
        language_var = tk.StringVar(value=selected.ocr_language)
        tables_var = tk.BooleanVar(value=selected.extract_tables)
        cleanup_var = tk.BooleanVar(value=selected.scan_cleanup)
        blank_var = tk.BooleanVar(value=selected.remove_blank_pages)
        markdown_var = tk.BooleanVar(value=selected.export_markdown)
        text_var = tk.BooleanVar(value=selected.export_text)
        json_var = tk.BooleanVar(value=selected.export_json)
        csv_var = tk.BooleanVar(value=selected.export_csv)
        searchable_var = tk.BooleanVar(value=selected.export_searchable_pdf)
        remember_var = tk.BooleanVar(value=self._remember_options)

        outer = tk.Frame(dialog, bg=BG)
        outer.pack(fill="both", expand=True, padx=22, pady=20)

        tk.Label(
            outer,
            text="OCR options",
            bg=BG,
            fg=TEXT,
            font=("Helvetica Neue", 20, "bold"),
            anchor="w",
        ).pack(fill="x")
        tk.Label(
            outer,
            text="These settings apply to the next document you process. Nothing is sent online.",
            bg=BG,
            fg=MUTED,
            font=("Helvetica Neue", 10),
            anchor="w",
            justify="left",
        ).pack(fill="x", pady=(4, 14))

        card = tk.Frame(outer, bg=CARD, highlightthickness=1, highlightbackground=CARD_BORDER)
        card.pack(fill="both", expand=True)
        content = tk.Frame(card, bg=CARD)
        content.pack(fill="both", expand=True, padx=18, pady=16)

        def heading(label: str) -> None:
            tk.Label(
                content,
                text=label,
                bg=CARD,
                fg=TEXT,
                font=("Helvetica Neue", 11, "bold"),
                anchor="w",
            ).pack(fill="x", pady=(8, 5))

        heading("Document")
        page_row = tk.Frame(content, bg=CARD)
        page_row.pack(fill="x")
        tk.Label(page_row, text="Process", bg=CARD, fg=MUTED, font=("Helvetica Neue", 10)).pack(side="left")
        page_entry = tk.Entry(
            page_row,
            textvariable=page_var,
            bg="#FAFAFB",
            fg=TEXT,
            relief="solid",
            bd=1,
            highlightthickness=0,
            font=("Helvetica Neue", 10),
            width=24,
        )
        page_entry.pack(side="left", padx=(10, 8), ipady=6)
        tk.Label(
            page_row,
            text="Examples: All   1-5   1-3, 7, 10-12",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
        ).pack(side="left")

        heading("OCR language")
        language_combo = ttk.Combobox(
            content,
            textvariable=language_var,
            values=("English", "English + Māori"),
            state="readonly",
            style="Modern.TCombobox",
            width=25,
        )
        language_combo.pack(anchor="w")
        tk.Label(
            content,
            text="English + Māori preserves Unicode and macrons in native text and generated files. "
                 "Photographed macrons remain dependent on the local RapidOCR recognition model.",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica Neue", 9),
            anchor="w",
            justify="left",
            wraplength=560,
        ).pack(fill="x", pady=(5, 0))

        heading("OCR processing")
        cleanup_check = tk.Checkbutton(
            content,
            text="Automatic scan cleanup — rotate sideways scans, deskew and enhance faint pages",
            variable=cleanup_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            selectcolor=CARD,
            anchor="w",
            justify="left",
            font=("Helvetica Neue", 10),
        )
        cleanup_check.pack(fill="x", pady=2)
        ToolTip(cleanup_check, "Rotates clearly sideways pages, straightens small skews and improves low-contrast scans before OCR.")

        blank_check = tk.Checkbutton(
            content,
            text="Remove pages that are confidently detected as blank",
            variable=blank_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            selectcolor=CARD,
            anchor="w",
            justify="left",
            font=("Helvetica Neue", 10),
        )
        blank_check.pack(fill="x", pady=2)
        ToolTip(blank_check, "Skips only pages that pass the conservative blank-page test. Leave this off when pale marks or signatures matter.")

        tables_check = tk.Checkbutton(
            content,
            text="Detect tables and build the visible cell grid",
            variable=tables_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            selectcolor=CARD,
            anchor="w",
            justify="left",
            font=("Helvetica Neue", 10),
        )
        tables_check.pack(fill="x", pady=2)
        ToolTip(tables_check, "Finds table structure, draws the coloured review grid and enables CSV table output.")

        heading("Output files")
        output_grid = tk.Frame(content, bg=CARD)
        output_grid.pack(fill="x")
        output_specs = (
            ("Markdown (.md)", markdown_var),
            ("Plain text (.txt)", text_var),
            ("Docling JSON (.json)", json_var),
        )
        for index, (label, variable) in enumerate(output_specs):
            tk.Checkbutton(
                output_grid,
                text=label,
                variable=variable,
                bg=CARD,
                fg=TEXT,
                activebackground=CARD,
                activeforeground=TEXT,
                selectcolor=CARD,
                anchor="w",
                font=("Helvetica Neue", 10),
            ).grid(row=index // 2, column=index % 2, sticky="w", padx=(0, 28), pady=3)

        csv_check = tk.Checkbutton(
            output_grid,
            text="Tables and cells (.csv)",
            variable=csv_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            disabledforeground="#A0A5AE",
            selectcolor=CARD,
            anchor="w",
            font=("Helvetica Neue", 10),
        )
        csv_check.grid(row=1, column=1, sticky="w", padx=(0, 28), pady=3)
        ToolTip(csv_check, "Creates CSV files from detected tables. This is available only when table detection is on.")

        searchable_check = tk.Checkbutton(
            output_grid,
            text="Searchable PDF",
            variable=searchable_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            selectcolor=CARD,
            anchor="w",
            font=("Helvetica Neue", 10),
        )
        searchable_check.grid(row=2, column=0, sticky="w", padx=(0, 28), pady=3)
        ToolTip(searchable_check, "Creates a PDF with an invisible text layer so Preview and other PDF apps can search and copy recognised text.")

        csv_selection = {"remembered": bool(csv_var.get())}

        def sync_csv_state(*_args) -> None:
            if tables_var.get():
                csv_check.configure(state="normal")
                if csv_selection["remembered"] and not csv_var.get():
                    csv_var.set(True)
            else:
                csv_selection["remembered"] = bool(csv_var.get())
                csv_var.set(False)
                csv_check.configure(state="disabled")

        tables_var.trace_add("write", sync_csv_state)
        sync_csv_state()

        remember_check = tk.Checkbutton(
            content,
            text="Remember these options for future documents",
            variable=remember_var,
            bg=CARD,
            fg=TEXT,
            activebackground=CARD,
            activeforeground=TEXT,
            selectcolor=CARD,
            anchor="w",
            font=("Helvetica Neue", 10),
        )
        remember_check.pack(fill="x", pady=(14, 0))
        ToolTip(remember_check, "Stores these OCR choices locally on this Mac. Document names and contents are never stored in preferences.")

        buttons = tk.Frame(outer, bg=BG)
        buttons.pack(fill="x", pady=(14, 0))

        def save_options() -> None:
            page_value = page_var.get().strip() or "All"
            try:
                parse_page_selection(page_value, 1000000)
            except ValueError as exc:
                messagebox.showerror("Invalid page selection", str(exc), parent=dialog)
                page_entry.focus_set()
                return
            outputs = [markdown_var.get(), text_var.get(), json_var.get(), searchable_var.get()]
            if csv_var.get() and tables_var.get():
                outputs.append(True)
            if not any(outputs):
                message = (
                    "CSV output requires table extraction. Turn on table extraction or select another file type."
                    if csv_var.get() and not tables_var.get()
                    else "Select at least one file type to create."
                )
                messagebox.showerror(
                    "Choose an output",
                    message,
                    parent=dialog,
                )
                return
            self.processing_options = ProcessingOptions(
                page_selection=page_value,
                extract_tables=tables_var.get(),
                scan_cleanup=cleanup_var.get(),
                remove_blank_pages=blank_var.get(),
                ocr_language=language_var.get(),
                export_markdown=markdown_var.get(),
                export_text=text_var.get(),
                export_json=json_var.get(),
                export_csv=csv_var.get(),
                export_searchable_pdf=searchable_var.get(),
            )
            self._remember_options = bool(remember_var.get())
            self.options_summary_var.set(self._format_options_summary())
            self._save_preferences()
            if self.selected_path is not None:
                self._set_status(
                    "Ready to process",
                    "Click Process document to render the selected pages once and begin local OCR.",
                    "info",
                )
            dialog.destroy()

        ModernButton(buttons, text="Save options", command=save_options, kind="primary").pack(side="right")
        ModernButton(buttons, text="Cancel", command=dialog.destroy, kind="secondary").pack(side="right", padx=(0, 8))
        page_entry.focus_set()
        dialog.bind("<Escape>", lambda _event: dialog.destroy())

    def choose_document(self) -> None:
        filename = filedialog.askopenfilename(title="Choose a document", filetypes=FILE_TYPES)
        if not filename:
            return
        # Selection loads a lightweight first-page preview only. Full selected-page
        # rendering and OCR still begin only when Process document is clicked.
        self._load_document_path(Path(filename), source="chooser")

    def _refresh_processing_preview(self) -> None:
        """Display page images already rendered by the active OCR job.

        The worker writes each page once into the final document folder. The UI
        reads those same files; it never asks the PDF renderer to run again.
        """
        if self._active_job_dir is None:
            return
        pages_dir = self._active_job_dir / "pages"
        paths = sorted(pages_dir.glob("page-*.png")) if pages_dir.exists() else []
        if not paths or paths == self.preview_page_paths:
            return
        had_preview = bool(self.preview_page_paths)
        self.preview_page_paths = paths
        for page_no, path in enumerate(paths, start=1):
            if page_no not in self.preview_page_sizes:
                try:
                    with Image.open(path) as image:
                        self.preview_page_sizes[page_no] = (float(image.width), float(image.height))
                except Exception:
                    pass
        self.pages_count_var.set(str(len(paths)))
        if self.current_page < 1 or self.current_page > len(paths):
            self.current_page = 1
            had_preview = False
        if not had_preview:
            self._display_current_page(fit=True)
        else:
            self.page_var.set(f"Page {self.current_page} of {len(paths)}")

    def start_processing(self) -> None:
        if self._busy or self.selected_path is None:
            return
        self._set_busy(True)
        self.processed = None
        self._active_job_dir = None
        self._cancel_requested = False
        self._processing_started_at = time.monotonic()
        self._clear_result_panels(keep_page_count=True)
        self._display_current_page(fit=False)
        self._append_log("")
        self._append_log("Starting document processing…")
        self._set_progress(0, "Starting")

        context = mp.get_context("spawn")
        self._worker_queue = context.Queue()
        self._worker_cancel_event = context.Event()
        self._worker_process = context.Process(
            target=_processing_worker_entry,
            args=(str(self.selected_path), self.processing_options.to_dict(), self._worker_queue, self._worker_cancel_event),
            daemon=False,
        )
        self._worker_process.start()
        self.after(100, self._poll_processing_worker)

    def _poll_processing_worker(self) -> None:
        queue = self._worker_queue
        process = self._worker_process
        if queue is None or process is None:
            return

        received_terminal_event = False
        while True:
            try:
                event = queue.get_nowait()
            except queue_module.Empty:
                break
            except (EOFError, OSError):
                break

            event_type = event.get("type")
            if event_type == "log":
                self._append_log(str(event.get("message", "")))
            elif event_type == "progress":
                percent = int(event.get("percent", 0) or 0)
                stage = str(event.get("stage", "Processing"))
                detail = str(event.get("detail", ""))
                job_dir = str(event.get("job_dir", ""))
                if job_dir:
                    self._active_job_dir = Path(job_dir)
                self._set_progress(percent, stage)
                elapsed = self._elapsed_processing_text()
                status_detail = detail
                if elapsed:
                    status_detail = f"{detail} · {elapsed}" if detail else elapsed
                self._set_status(stage, status_detail, "working")
                if stage == "Preparing pages":
                    self._refresh_processing_preview()
            elif event_type == "done":
                received_terminal_event = True
                output_dir = Path(str(event.get("output_dir", "")))
                try:
                    result = load_saved_document(output_dir)
                except Exception as exc:
                    self._processing_failed(
                        f"The OCR job finished, but its saved result could not be reopened: {exc}",
                        traceback.format_exc(),
                    )
                else:
                    self._processing_finished(result)
                break
            elif event_type == "cancelled":
                received_terminal_event = True
                job_dir = str(event.get("job_dir", ""))
                if job_dir:
                    self._active_job_dir = Path(job_dir)
                self._processing_cancelled()
                break
            elif event_type == "error":
                received_terminal_event = True
                self._processing_failed(
                    str(event.get("message", "Processing failed")),
                    str(event.get("details", "")),
                    str(event.get("error_type", "")),
                )
                break

        if received_terminal_event:
            self._dispose_worker_process()
            return

        if process.is_alive():
            self.after(100, self._poll_processing_worker)
            return

        exit_code = process.exitcode
        if self._cancel_requested:
            self._processing_cancelled()
            return
        self._dispose_worker_process()
        self._processing_failed(
            "The OCR worker stopped unexpectedly.",
            f"Worker exit code: {exit_code}",
        )

    def _elapsed_processing_text(self) -> str:
        if self._processing_started_at is None:
            return ""
        seconds = max(0, int(time.monotonic() - self._processing_started_at))
        minutes, seconds = divmod(seconds, 60)
        return f"Elapsed {minutes}:{seconds:02d}"

    def _set_progress(self, percent: int, stage: str) -> None:
        percent = max(0, min(100, int(percent)))
        self._last_progress_percent = percent
        self.progress.configure(value=percent)
        self.progress_percent_var.set(f"{percent}%")
        self.progress_stage_var.set(stage)

    def cancel_processing(self) -> None:
        process = self._worker_process
        if not self._busy or process is None or self._cancel_requested:
            return
        self._cancel_requested = True
        self.cancel_button.set_enabled(False)
        self._set_status(
            "Cancelling",
            "Finishing the current safe step, then stopping the OCR worker.",
            "working",
        )
        self._append_log("Cancellation requested by the user.")

        if self._worker_cancel_event is not None:
            try:
                self._worker_cancel_event.set()
            except Exception:
                pass

        # Rendering and result-writing stages can stop cooperatively. Docling's
        # blocking recognition stage cannot, so force-stop only after a short
        # grace period. The GUI remains responsive throughout.
        if self._cancel_force_after_id is not None:
            try:
                self.after_cancel(self._cancel_force_after_id)
            except Exception:
                pass
        self._cancel_force_after_id = self.after(2500, self._force_cancel_if_needed)

    def _force_cancel_if_needed(self) -> None:
        self._cancel_force_after_id = None
        if not self._cancel_requested or not self._busy:
            return
        process = self._worker_process
        if process is not None and process.is_alive():
            self._append_log("The OCR engine was still busy; stopping its isolated worker process now.")
            try:
                process.terminate()
                process.join(timeout=1.0)
                if process.is_alive() and hasattr(process, "kill"):
                    process.kill()
                    process.join(timeout=1.0)
            except Exception as exc:
                self._append_log(f"Could not stop the OCR worker cleanly: {exc}")
        self._processing_cancelled()

    def _processing_cancelled(self) -> None:
        if not self._busy and self._worker_process is None:
            return

        # Completion may race with the Cancel click. A valid manifest always wins.
        active_dir = self._active_job_dir
        if active_dir and (active_dir / "manifest.json").exists():
            self._cancel_requested = False
            self._dispose_worker_process()
            try:
                result = load_saved_document(active_dir)
            except Exception as exc:
                self._processing_failed(str(exc), traceback.format_exc())
            else:
                self._processing_finished(result)
            return

        if active_dir and active_dir.exists():
            try:
                marker = active_dir / "CANCELLED.txt"
                if not marker.exists():
                    marker.write_text(
                        "This OCR job was cancelled by the user. The original input document was not changed.\n",
                        encoding="utf-8",
                    )
                if not active_dir.name.endswith("-CANCELLED"):
                    target = active_dir.with_name(active_dir.name + "-CANCELLED")
                    suffix = 2
                    while target.exists():
                        target = active_dir.with_name(f"{active_dir.name}-CANCELLED ({suffix})")
                        suffix += 1
                    active_dir.rename(target)
                    self._active_job_dir = target
                    self._append_log(f"Partial job retained at: {target}")
            except Exception as exc:
                self._append_log(f"Could not label the partial job as cancelled: {exc}")

        self._dispose_worker_process()
        self._cancel_requested = False
        self._set_busy(False)
        self._set_progress(0, "Cancelled")
        self._set_status(
            "Cancelled",
            "Processing stopped safely. Choose Process document to start again.",
            "info",
        )

    def _dispose_worker_process(self) -> None:
        if self._cancel_force_after_id is not None:
            try:
                self.after_cancel(self._cancel_force_after_id)
            except Exception:
                pass
            self._cancel_force_after_id = None
        process = self._worker_process
        if process is not None:
            try:
                # Completed workers normally exit immediately after their terminal
                # queue event. Give them a brief chance to close naturally before
                # using termination as a final cleanup fallback.
                process.join(timeout=0.3)
                if process.is_alive():
                    process.terminate()
                    process.join(timeout=0.5)
                if process.is_alive() and hasattr(process, "kill"):
                    process.kill()
                    process.join(timeout=0.2)
            except Exception:
                pass
        queue = self._worker_queue
        if queue is not None:
            try:
                queue.cancel_join_thread()
                queue.close()
            except Exception:
                pass
        self._worker_process = None
        self._worker_queue = None
        self._worker_cancel_event = None

    def _processing_finished(self, result: ProcessedDocument) -> None:
        self._cancel_requested = False
        self._set_busy(False)
        self._set_progress(100, "Completed")
        self._apply_processed_result(result)

    def _apply_processed_result(self, result: ProcessedDocument) -> None:
        self.processed = result
        self.selected_path = result.input_path
        self.current_page = 1
        self.zoom = 1.0
        self.open_button.set_enabled(True)
        self.open_text_button.set_enabled(bool(result.text_path and result.text_path.exists()))
        self.process_button.set_enabled(result.input_path.exists())
        self.file_name_var.set(result.input_path.name)
        self.file_path_var.set(str(result.input_path))

        self._populate_extracted_text(result)

        cell_count = sum(len(cells) for cells in result.overlays.values())
        self.pages_count_var.set(str(len(result.page_image_paths)))
        self.tables_count_var.set(str(len(result.tables)))
        self.cells_count_var.set(str(cell_count))

        if result.tables:
            self._table_labels = [
                f"Table {index} · {len(dataframe)} rows × {len(dataframe.columns)} columns"
                for index, dataframe in enumerate(result.tables, start=1)
            ]
            self.table_combo.configure(values=self._table_labels)
            primary_index = self._find_primary_table(result)
            self.table_combo.current(primary_index)
            self.table_var.set(self._table_labels[primary_index])
            self._select_table(primary_index, move_document=False)
            csv_available = bool(result.table_csv_paths)
            self.open_csv_button.set_enabled(csv_available)
            self.csv_note.configure(
                text=(
                    f"{len(result.tables)} table(s) exported. The most transaction-like table was selected automatically."
                    if csv_available
                    else f"{len(result.tables)} table(s) detected for review. CSV output was disabled in OCR options."
                )
            )
            self._set_active_tab("csv")
        else:
            self._table_labels = []
            self.table_combo.configure(values=[])
            self.table_var.set("No tables detected")
            self.open_csv_button.set_enabled(False)
            self._clear_tree()
            self.csv_note.configure(
                text=("Table extraction was disabled for this document." if not result.processing_options.get("extract_tables", True) else "No table was detected. Extracted text remains available.")
            )
            self._set_active_tab("text")

        self._display_current_page(fit=True)
        self._set_status(
            "Completed",
            f"{len(result.page_image_paths)} page(s), {len(result.tables)} table(s), {cell_count} grid cell(s).",
            "success",
        )

    def _processing_failed(
        self,
        message: str,
        details: str,
        error_type: str = "",
    ) -> None:
        self._cancel_requested = False
        self._set_busy(False)
        self._set_progress(0, "Failed")
        self._append_log(details)
        self.processed = None
        self._display_current_page(fit=False)

        friendly = message
        if error_type == "DocumentPasswordError":
            friendly = "This PDF is password-protected. Export or save an unlocked copy and try again."
        elif error_type == "DocumentReadError":
            friendly = message or "The document could not be read. It may be damaged."
        elif error_type == "InsufficientStorageError":
            friendly = message
        elif error_type == "OcrEngineError":
            friendly = message or "The local OCR engine could not complete this document."
        elif error_type == "OutputWriteError":
            friendly = message or "The result files could not be saved. Check Desktop permissions and free storage."
        elif error_type == "FileNotFoundError":
            friendly = "The selected document could not be found. It may have been moved or deleted."
        elif error_type == "ValueError":
            friendly = message or "The selected file type is not supported."

        self._set_status("Processing failed", friendly, "error")
        messagebox.showerror(
            "Processing failed",
            f"{friendly}\n\nThe preview remains visible. Technical details are saved in ERROR.txt inside the result folder.",
        )

    def _set_busy(self, busy: bool) -> None:
        self._busy = busy
        if busy:
            self.choose_button.set_enabled(False)
            self.options_button.set_enabled(False)
            self.process_button.set_enabled(False)
            self.cancel_button.set_enabled(True)
            self.open_button.set_enabled(False)
            self.open_csv_button.set_enabled(False)
            self.open_text_button.set_enabled(False)
            self._set_status(
                "Processing locally",
                "Preparing the OCR job. The document remains on this Mac.",
                "working",
            )
        else:
            self.choose_button.set_enabled(True)
            self.options_button.set_enabled(True)
            self.process_button.set_enabled(self.selected_path is not None)
            self.cancel_button.set_enabled(False)
            self.open_button.set_enabled(self.processed is not None)
            self.open_csv_button.set_enabled(bool(self.processed and self.processed.table_csv_paths))
            self.open_text_button.set_enabled(bool(self.processed and self.processed.text_path and self.processed.text_path.exists()))

    def _clear_result_panels(self, keep_page_count: bool = False) -> None:
        self.text_box.delete("1.0", "end")
        self._clear_tree()
        self._active_table_index = None
        self._selected_dataframe_row = None
        self.table_combo.configure(values=[])
        self.table_var.set("No tables")
        self.csv_note.configure(text="Waiting for processing.")
        self.tables_count_var.set("—")
        self.cells_count_var.set("—")
        self.open_csv_button.set_enabled(False)
        self.open_text_button.set_enabled(False)
        if not keep_page_count:
            self.pages_count_var.set("—")
        self.cell_info_var.set("A source preview appears after selection. Detected grid cells appear after OCR.")

    def _append_log(self, message: str) -> None:
        # The worker writes processing.log directly inside the result folder.
        # Version 1.0.4 deliberately has no visible or in-memory live-log panel.
        _ = message

    def _clear_tree(self) -> None:
        self.tree.delete(*self.tree.get_children())
        self.tree.configure(columns=())
        self._tree_items = []

    def _raw_text_role(self, line: str, previous_blank: bool) -> str | None:
        stripped = line.strip()
        if not stripped:
            return None
        lower = stripped.lower()
        if any(
            phrase in lower
            for phrase in (
                "due now",
                "pay immediately",
                "overdue",
                "important",
                "urgent",
                "final notice",
            )
        ):
            return "warning"
        if any(
            token in lower
            for token in (
                "account no",
                "account number",
                "gst:",
                "ird number",
                "page no",
                "statement no",
                "opening date",
                "period end",
            )
        ):
            return "metadata"
        if previous_blank and len(stripped) <= 64 and not stripped.startswith(("|", "┌", "├", "└")):
            if not stripped.endswith((".", ",", ":", ";")):
                return "document_heading"
        return None

    def _populate_extracted_text(self, result: ProcessedDocument) -> None:
        self.text_box.delete("1.0", "end")
        self.text_box.insert("end", "OCR DOCUMENT TEXT\n", ("section_heading",))
        self.text_box.insert(
            "end",
            "The wording below is the direct local OCR/text extraction.\n\n",
            ("metadata",),
        )

        previous_blank = True
        for raw_line in result.extracted_text.splitlines():
            role = self._raw_text_role(raw_line, previous_blank)
            tags = (role,) if role else ()
            self.text_box.insert("end", raw_line + "\n", tags)
            previous_blank = not raw_line.strip()

        if result.tables:
            self.text_box.insert(
                "end",
                "\n\nALIGNED DETECTED TABLES\n",
                ("section_heading",),
            )
            self.text_box.insert(
                "end",
                "Click a table or row here to synchronise the document grid and CSV preview.\n\n",
                ("metadata",),
            )

        for table_index, dataframe in enumerate(result.tables):
            table_number = table_index + 1
            table_tag = f"text-table-{table_number}"
            title_tag = f"text-table-title-{table_number}"
            title = (
                f"TABLE {table_number} — {len(dataframe)} rows × "
                f"{len(dataframe.columns)} columns\n"
            )
            self.text_box.insert(
                "end",
                title,
                ("section_heading", table_tag, title_tag),
            )
            self.text_box.tag_bind(
                title_tag,
                "<Button-1>",
                lambda _event, selected=table_index: self._select_table(
                    selected,
                    move_document=True,
                    switch_to_csv=False,
                ),
            )

            rendered_lines, truncated = format_dataframe_as_box_table(dataframe)
            for line, row_index, role in rendered_lines:
                tags = [table_tag]
                if role == "border":
                    tags.append("table_border")
                elif role == "header":
                    tags.append("table_header")
                elif role == "row":
                    tags.append("table_row")
                    row_tag = f"text-table-{table_number}-row-{row_index}"
                    tags.append(row_tag)
                    self.text_box.tag_bind(
                        row_tag,
                        "<Button-1>",
                        lambda _event, selected_table=table_index, selected_row=row_index: self._select_table(
                            selected_table,
                            row_index=selected_row,
                            move_document=True,
                            switch_to_csv=False,
                        ),
                    )
                else:
                    tags.append("table_note")
                self.text_box.insert("end", line + "\n", tuple(tags))
            if truncated:
                self.text_box.insert(
                    "end",
                    f"Preview limited to 500 of {len(dataframe)} rows; "
                    "the CSV contains every row.\n",
                    ("table_note", table_tag),
                )
            self.text_box.insert("end", "\n")


    def _highlight_text_table(
        self,
        table_index: int,
        row_index: int | None = None,
        *,
        scroll: bool = False,
    ) -> None:
        self.text_box.tag_remove("selected_table", "1.0", "end")
        self.text_box.tag_remove("selected_row", "1.0", "end")
        table_tag = f"text-table-{table_index + 1}"
        ranges = self.text_box.tag_ranges(table_tag)
        for start, finish in zip(ranges[0::2], ranges[1::2]):
            self.text_box.tag_add("selected_table", start, finish)
        target = ranges[0] if ranges else None
        if row_index is not None:
            row_tag = f"text-table-{table_index + 1}-row-{row_index}"
            row_ranges = self.text_box.tag_ranges(row_tag)
            for start, finish in zip(row_ranges[0::2], row_ranges[1::2]):
                self.text_box.tag_add("selected_row", start, finish)
            if row_ranges:
                target = row_ranges[0]
        self.text_box.tag_raise("selected_table")
        self.text_box.tag_raise("selected_row")
        if scroll and target is not None:
            self.text_box.see(target)

    def _overlay_header_offset(self, table_index: int) -> int:
        if not self.processed or not (0 <= table_index < len(self.processed.tables)):
            return 0
        overlay_rows = {
            cell.row
            for cells in self.processed.overlays.values()
            for cell in cells
            if cell.table_index == table_index + 1
        }
        dataframe_rows = len(self.processed.tables[table_index])
        if 0 in overlay_rows and overlay_rows and max(overlay_rows) >= dataframe_rows:
            return 1
        return 0

    def _dataframe_row_from_overlay(self, table_index: int, overlay_row: int) -> int | None:
        offset = self._overlay_header_offset(table_index)
        if offset and overlay_row == 0:
            return None
        row_index = overlay_row - offset
        if not self.processed or not (0 <= table_index < len(self.processed.tables)):
            return None
        if 0 <= row_index < len(self.processed.tables[table_index]):
            return row_index
        return None

    def _table_page(self, table_index: int) -> int | None:
        if not self.processed:
            return None
        pages = [
            cell.page_no
            for cells in self.processed.overlays.values()
            for cell in cells
            if cell.table_index == table_index + 1
        ]
        return min(pages) if pages else None

    def _show_table(self, table_index: int, selected_row: int | None = None) -> None:
        if not self.processed or not (0 <= table_index < len(self.processed.tables)):
            self._clear_tree()
            return
        dataframe = self.processed.tables[table_index]
        self._clear_tree()
        self._active_table_index = table_index
        column_ids = [f"column-{i}" for i in range(len(dataframe.columns))]
        self.tree.configure(columns=column_ids)
        for index, column_id in enumerate(column_ids):
            heading = str(dataframe.columns[index])
            values = [_clean_display_value(value) for value in dataframe.iloc[:100, index].tolist()]
            numeric = _is_numeric_column(values)
            width = max(105, min(280, max([len(heading), *(len(value) for value in values)] or [10]) * 10 + 42))
            self.tree.heading(column_id, text=heading)
            self.tree.column(
                column_id,
                width=width,
                minwidth=85,
                stretch=True,
                anchor="e" if numeric else "w",
            )
        for row_number, (_, row) in enumerate(dataframe.head(500).iterrows()):
            values = [_clean_display_value(value) for value in row.tolist()]
            tag = "even" if row_number % 2 == 0 else "odd"
            item = self.tree.insert("", "end", values=values, tags=(tag,))
            self._tree_items.append(item)
        self.tree.tag_configure("even", background="#FFFFFF")
        self.tree.tag_configure("odd", background="#F8F9FB")
        if len(dataframe) > 500:
            self.csv_note.configure(
                text=f"Previewing 500 of {len(dataframe)} rows; the saved CSV contains all rows."
            )
        else:
            self.csv_note.configure(
                text=f"Table {table_index + 1}: {len(dataframe)} row(s) × {len(dataframe.columns)} column(s)."
            )
        if selected_row is not None and 0 <= selected_row < len(self._tree_items):
            item = self._tree_items[selected_row]
            self._syncing_selection = True
            try:
                self.tree.selection_set(item)
                self.tree.focus(item)
                self.tree.see(item)
            finally:
                self._syncing_selection = False

    def _select_table(
        self,
        table_index: int,
        row_index: int | None = None,
        *,
        move_document: bool = True,
        switch_to_csv: bool = False,
    ) -> None:
        if not self.processed or not (0 <= table_index < len(self.processed.tables)):
            return
        self._active_table_index = table_index
        self._selected_dataframe_row = row_index
        self._syncing_selection = True
        try:
            self.table_combo.current(table_index)
            if table_index < len(self._table_labels):
                self.table_var.set(self._table_labels[table_index])
            self._show_table(table_index, selected_row=row_index)
        finally:
            self._syncing_selection = False
        self._highlight_text_table(
            table_index,
            row_index,
            scroll=self._active_tab_key == "text",
        )
        if move_document:
            page = self._table_page(table_index)
            if page is not None:
                self.current_page = page
            self._display_current_page(fit=False)
        if switch_to_csv:
            self._set_active_tab("csv")

    def _tree_row_selected(self, _event=None) -> None:
        if self._syncing_selection or self._active_table_index is None:
            return
        selection = self.tree.selection()
        if not selection:
            return
        try:
            row_index = self._tree_items.index(selection[0])
        except ValueError:
            return
        self._selected_dataframe_row = row_index
        self._highlight_text_table(self._active_table_index, row_index, scroll=False)
        page = self._table_page(self._active_table_index)
        if page is not None:
            self.current_page = page
        self._display_current_page(fit=False)

    def _find_primary_table(self, result: ProcessedDocument) -> int:
        keywords = {
            "transaction": 8,
            "date": 5,
            "debit": 5,
            "withdrawal": 5,
            "deposit": 5,
            "balance": 4,
            "amount": 4,
            "description": 4,
            "reference": 3,
            "details": 2,
            "account": 1,
        }
        best_index = 0
        best_score = float("-inf")
        for index, dataframe in enumerate(result.tables):
            header_text = " ".join(str(column) for column in dataframe.columns).lower()
            sample_text = " ".join(
                str(value)
                for value in dataframe.head(3).fillna("").to_numpy().flatten().tolist()
            ).lower()
            combined = f"{header_text} {sample_text}"
            score = min(len(dataframe), 30) * 0.35 + len(dataframe.columns) * 0.75
            for word, weight in keywords.items():
                if word in combined:
                    score += weight
            if len(dataframe) >= 3 and len(dataframe.columns) >= 3:
                score += 4
            if score > best_score:
                best_index = index
                best_score = score
        return best_index

    def _table_changed(self, _event=None) -> None:
        if self._syncing_selection:
            return
        index = self.table_combo.current()
        if index >= 0:
            self._select_table(index, move_document=True)

    def _active_pages(self) -> tuple[list[Path], dict[int, tuple[float, float]], dict[int, list[OverlayCell]]]:
        if self.processed:
            return self.processed.page_image_paths, self.processed.page_sizes, self.processed.overlays
        return self.preview_page_paths, self.preview_page_sizes, {}

    def _display_current_page(self, fit: bool = False) -> None:
        paths, page_sizes, overlays = self._active_pages()
        if not paths:
            return
        self.current_page = max(1, min(self.current_page, len(paths)))
        if self._page_original is not None:
            try:
                self._page_original.close()
            except Exception:
                pass
            self._page_original = None
        with Image.open(paths[self.current_page - 1]) as image:
            self._page_original = image.convert("RGB").copy()
        if fit:
            self.update_idletasks()
            mode = self._fit_mode if self._fit_mode in {"page", "width"} else "page"
            self._fit_zoom(mode)
        display_width = max(1, int(self._page_original.width * self.zoom))
        display_height = max(1, int(self._page_original.height * self.zoom))
        resized = self._page_original.resize((display_width, display_height), Image.Resampling.LANCZOS)
        try:
            self._page_photo = ImageTk.PhotoImage(resized)
        finally:
            resized.close()

        self.canvas.delete("all")
        margin = 24
        self.canvas.create_rectangle(
            margin - 2,
            margin - 2,
            margin + display_width + 2,
            margin + display_height + 2,
            fill="#FFFFFF",
            outline="#112318",
            width=1,
        )
        self.canvas.create_image(margin, margin, anchor="nw", image=self._page_photo)
        coord_width, coord_height = page_sizes.get(
            self.current_page,
            (float(self._page_original.width), float(self._page_original.height)),
        )
        scale_x = display_width / max(float(coord_width), 1.0)
        scale_y = display_height / max(float(coord_height), 1.0)
        cells = overlays.get(self.current_page, []) if self.grid_visible else []
        table_bounds: dict[int, list[float]] = {}
        selected_overlay_row = None
        if self._active_table_index is not None and self._selected_dataframe_row is not None:
            selected_overlay_row = (
                self._selected_dataframe_row
                + self._overlay_header_offset(self._active_table_index)
            )

        # Thin cell lines remain readable when a full page is fitted. The previous
        # three-pixel lines could make small cells look like solid colour blocks.
        normal_width = 1 if self.zoom <= 1.15 else 2
        active_width = 2 if self.zoom <= 1.15 else 3
        selected_width = 3 if self.zoom <= 1.15 else 4

        for index, cell in enumerate(cells):
            palette_index = (cell.table_index - 1) % len(GRID_COLOURS)
            colour = GRID_COLOURS[palette_index]
            soft_colour = GRID_SOFT_COLOURS[palette_index]
            table_zero_index = cell.table_index - 1
            is_active_table = self._active_table_index == table_zero_index
            is_selected_row = (
                is_active_table
                and selected_overlay_row is not None
                and cell.row == selected_overlay_row
            )
            tag = f"grid-cell-{index}"
            x1 = margin + cell.x1 * scale_x
            y1 = margin + cell.y1 * scale_y
            x2 = margin + cell.x2 * scale_x
            y2 = margin + cell.y2 * scale_y

            rectangle_options = {
                "outline": colour if is_active_table else soft_colour,
                "width": active_width if is_active_table else normal_width,
                "tags": (tag, "grid-cell"),
            }
            if is_selected_row:
                rectangle_options.update(
                    outline="#112318",
                    width=selected_width,
                    fill=colour,
                    stipple="gray25",
                )
            self.canvas.create_rectangle(x1, y1, x2, y2, **rectangle_options)
            self.canvas.tag_bind(
                tag,
                "<Button-1>",
                lambda _event, selected=cell, selected_tag=tag: self._show_cell_details(selected, selected_tag),
            )
            bounds = table_bounds.setdefault(cell.table_index, [x1, y1, x2, y2])
            bounds[0] = min(bounds[0], x1)
            bounds[1] = min(bounds[1], y1)
            bounds[2] = max(bounds[2], x2)
            bounds[3] = max(bounds[3], y2)

        for table_index, bounds in table_bounds.items():
            palette_index = (table_index - 1) % len(GRID_COLOURS)
            colour = GRID_COLOURS[palette_index]
            soft_colour = GRID_SOFT_COLOURS[palette_index]
            is_active_table = self._active_table_index == table_index - 1

            # A single outer border makes the selected table obvious without
            # obscuring the contents of every small cell.
            if is_active_table:
                self.canvas.create_rectangle(
                    bounds[0] - 3,
                    bounds[1] - 3,
                    bounds[2] + 3,
                    bounds[3] + 3,
                    outline=colour,
                    width=3,
                    tags=("active-table-outline",),
                )

            label_x = bounds[0]
            label_y = max(margin + 2, bounds[1] - 24)
            label_tag = f"table-label-{table_index}"
            label_text = f"TABLE {table_index}" + ("  SELECTED" if is_active_table else "")
            text_id = self.canvas.create_text(
                label_x + 8,
                label_y + 10,
                anchor="w",
                text=label_text,
                fill="#112318",
                font=("Helvetica Neue", 8, "bold"),
                tags=(label_tag, "table-label"),
            )
            bbox = self.canvas.bbox(text_id)
            if bbox:
                rect = self.canvas.create_rectangle(
                    bbox[0] - 6,
                    bbox[1] - 3,
                    bbox[2] + 6,
                    bbox[3] + 3,
                    fill=colour if is_active_table else soft_colour,
                    outline="#112318" if is_active_table else soft_colour,
                    width=2 if is_active_table else 1,
                    tags=(label_tag, "table-label"),
                )
                self.canvas.tag_lower(rect, text_id)
                self.canvas.tag_bind(
                    label_tag,
                    "<Button-1>",
                    lambda _event, selected=table_index - 1: self._select_table(
                        selected,
                        move_document=False,
                        switch_to_csv=True,
                    ),
                )

        self.canvas.configure(scrollregion=(0, 0, display_width + margin * 2, display_height + margin * 2))
        self.page_var.set(f"{self.current_page} / {len(paths)}")
        if self.processed:
            if self.grid_visible:
                self.cell_info_var.set(
                    f"{len(cells)} detected cell(s) on this page. Click a coloured cell to inspect its table, row and column."
                )
            else:
                self.cell_info_var.set("Grid hidden. Use Show grid to display detected table cells.")
        else:
            self.cell_info_var.set("Source preview loaded. The detected cell grid will be added after processing.")

    def _show_cell_details(self, cell: OverlayCell, selected_tag: str) -> None:
        self._selected_cell_tag = selected_tag
        table_index = cell.table_index - 1
        row_index = self._dataframe_row_from_overlay(table_index, cell.row)
        self.cell_info_var.set(
            f"Table {cell.table_index} · row {cell.row + 1} · column {cell.column + 1} — {cell.text or '[blank cell]'}"
        )
        if self.processed and 0 <= table_index < len(self.processed.tables):
            self._select_table(
                table_index,
                row_index=row_index,
                move_document=False,
                switch_to_csv=True,
            )
            # Redraw after setting the selected row so every cell in the row is
            # highlighted together, rather than only the clicked rectangle.
            self._display_current_page(fit=False)

    def toggle_grid(self) -> None:
        self.grid_visible = not self.grid_visible
        self.grid_button.configure(text="Hide grid" if self.grid_visible else "Show grid")
        self._display_current_page(fit=False)

    def _fit_zoom(self, mode: Optional[str] = None) -> None:
        if self._page_original is None:
            return
        selected_mode = mode or self._fit_mode
        width = max(self.canvas.winfo_width() - 65, 200)
        height = max(self.canvas.winfo_height() - 65, 200)
        if selected_mode == "width":
            target = width / self._page_original.width
        else:
            target = min(width / self._page_original.width, height / self._page_original.height)
        self.zoom = max(0.1, min(target, 4.0))

    def fit_page(self) -> None:
        if self._active_pages()[0]:
            self._fit_mode = "page"
            self._display_current_page(fit=True)
            self.canvas.xview_moveto(0)
            self.canvas.yview_moveto(0)

    def fit_width(self) -> None:
        if self._active_pages()[0]:
            self._fit_mode = "width"
            self._display_current_page(fit=True)
            self.canvas.xview_moveto(0)
            self.canvas.yview_moveto(0)

    def zoom_actual(self) -> None:
        if self._active_pages()[0]:
            self._fit_mode = "actual"
            self.zoom = 1.0
            self._display_current_page()

    def zoom_in(self) -> None:
        if self._active_pages()[0]:
            self._fit_mode = "custom"
            self.zoom = min(self.zoom * 1.2, 4.0)
            self._display_current_page()

    def zoom_out(self) -> None:
        if self._active_pages()[0]:
            self._fit_mode = "custom"
            self.zoom = max(self.zoom / 1.2, 0.1)
            self._display_current_page()

    def _on_canvas_mousewheel(self, event):
        if not self._active_pages()[0]:
            return None
        delta = int(getattr(event, "delta", 0))
        if delta == 0:
            return "break"
        # Plain wheel or trackpad scrolling zooms directly over the document.
        # Smaller macOS trackpad deltas use a gentler step than mouse wheels.
        magnitude = 1.05 if abs(delta) < 120 else 1.10
        factor = magnitude if delta > 0 else 1 / magnitude
        self._zoom_at_canvas_point(event.x, event.y, factor)
        return "break"

    def _on_canvas_wheel_up(self, event):
        if self._active_pages()[0]:
            self._zoom_at_canvas_point(event.x, event.y, 1.10)
        return "break"

    def _on_canvas_wheel_down(self, event):
        if self._active_pages()[0]:
            self._zoom_at_canvas_point(event.x, event.y, 1 / 1.10)
        return "break"

    def _zoom_at_canvas_point(self, x: int, y: int, factor: float) -> None:
        if self._page_original is None:
            return
        old_zoom = self.zoom
        new_zoom = max(0.1, min(old_zoom * factor, 4.0))
        if abs(new_zoom - old_zoom) < 1e-6:
            return
        margin = 24
        image_x = max(0.0, (self.canvas.canvasx(x) - margin) / old_zoom)
        image_y = max(0.0, (self.canvas.canvasy(y) - margin) / old_zoom)
        self._fit_mode = "custom"
        self.zoom = new_zoom
        self._display_current_page()
        self.update_idletasks()
        region = self.canvas.bbox("all")
        if not region:
            return
        total_width = max(1, region[2] - region[0])
        total_height = max(1, region[3] - region[1])
        target_x = margin + image_x * new_zoom - x
        target_y = margin + image_y * new_zoom - y
        self.canvas.xview_moveto(max(0.0, min(1.0, target_x / total_width)))
        self.canvas.yview_moveto(max(0.0, min(1.0, target_y / total_height)))

    def _toggle_actual_fit(self, _event=None) -> str:
        if not self._active_pages()[0]:
            return "break"
        if abs(self.zoom - 1.0) <= 0.03:
            self.fit_page()
        else:
            self.zoom_actual()
        return "break"

    def _begin_canvas_pan(self, event) -> str:
        self._canvas_pan_in_progress = True
        self.canvas.scan_mark(event.x, event.y)
        return "break"

    def _drag_canvas_pan(self, event) -> str:
        if self._canvas_pan_in_progress:
            self.canvas.scan_dragto(event.x, event.y, gain=1)
        return "break"

    def _end_canvas_pan(self, _event=None) -> str:
        self._canvas_pan_in_progress = False
        return "break"

    def _space_pan_on(self, _event=None) -> str:
        self._space_pan_active = True
        self.canvas.configure(cursor="fleur")
        return "break"

    def _space_pan_off(self, _event=None) -> str:
        self._space_pan_active = False
        self._canvas_pan_in_progress = False
        self.canvas.configure(cursor="")
        return "break"

    def _space_pan_press(self, event):
        if not self._space_pan_active:
            return None
        return self._begin_canvas_pan(event)

    def _space_pan_drag(self, event):
        if not self._space_pan_active:
            return None
        return self._drag_canvas_pan(event)

    def _space_pan_release(self, event):
        if not self._space_pan_active:
            return None
        return self._end_canvas_pan(event)

    def _sync_selection_to_current_page(self) -> None:
        """Keep the page, CSV preview and extracted text on the same table."""
        if not self.processed:
            return
        table_indices = sorted(
            {
                cell.table_index - 1
                for cell in self.processed.overlays.get(self.current_page, [])
                if cell.table_index > 0
            }
        )
        if not table_indices:
            return
        if self._active_table_index not in table_indices:
            self._select_table(
                table_indices[0],
                row_index=None,
                move_document=False,
                switch_to_csv=False,
            )

    def previous_page(self) -> None:
        if self.current_page > 1:
            self.current_page -= 1
            self._selected_cell_tag = None
            self._sync_selection_to_current_page()
            self._display_current_page(fit=True)

    def next_page(self) -> None:
        paths = self._active_pages()[0]
        if self.current_page < len(paths):
            self.current_page += 1
            self._selected_cell_tag = None
            self._sync_selection_to_current_page()
            self._display_current_page(fit=True)

    def _open_path(self, path: Path, title: str) -> None:
        try:
            if sys.platform == "darwin":
                subprocess.run(["open", str(path)], check=True)
            elif os.name == "nt":
                os.startfile(str(path))  # type: ignore[attr-defined]
            else:
                subprocess.run(["xdg-open", str(path)], check=True)
        except Exception as exc:
            messagebox.showerror(title, str(exc))

    def open_selected_csv(self) -> None:
        if not self.processed or not self.processed.table_csv_paths:
            messagebox.showinfo("No CSV available", "No detected table CSV is available for this document.")
            return
        index = self._active_table_index if self._active_table_index is not None else 0
        index = max(0, min(index, len(self.processed.table_csv_paths) - 1))
        self._open_path(self.processed.table_csv_paths[index], "Could not open CSV")

    def open_extracted_text(self) -> None:
        if not self.processed or not self.processed.text_path or not self.processed.text_path.exists():
            messagebox.showinfo("No extracted text", "No extracted-text file is available for this document.")
            return
        self._open_path(self.processed.text_path, "Could not open extracted text")

    def open_output_folder(self) -> None:
        if not self.processed:
            return
        self._open_path(self.processed.output_dir, "Could not open folder")

    def _on_close(self) -> None:
        self._save_preferences()
        if self._page_original is not None:
            try:
                self._page_original.close()
            except Exception:
                pass
            self._page_original = None
        if self._worker_process is not None:
            self._cancel_requested = True
            if self._worker_cancel_event is not None:
                try:
                    self._worker_cancel_event.set()
                except Exception:
                    pass
            self._dispose_worker_process()
        self.destroy()


def main() -> None:
    app = PupsterOcrApp()
    startup_paths = [argument for argument in sys.argv[1:] if argument and not argument.startswith("-psn_")]
    if startup_paths:
        app.after(100, lambda: app._handle_external_paths(startup_paths, source="Finder"))
    app.mainloop()


if __name__ == "__main__":
    mp.freeze_support()
    main()
