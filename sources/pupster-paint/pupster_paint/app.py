"""Classic desktop controls around one canvas. No accounts or network access."""
from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import traceback

from PySide6.QtCore import QEvent, QPoint, QRect, QSize, QStandardPaths, Qt, QTimer, Signal
from PySide6.QtGui import QAction, QActionGroup, QColor, QFont, QImage, QImageReader, QKeySequence, QPalette
from PySide6.QtWidgets import (
    QApplication, QCheckBox, QColorDialog, QComboBox, QDialog, QDialogButtonBox,
    QDoubleSpinBox, QFileDialog, QFontComboBox, QFormLayout, QFrame, QGridLayout,
    QHBoxLayout, QLabel, QMainWindow, QMenu, QMessageBox, QPushButton,
    QScrollArea, QSizePolicy, QSpinBox, QTextEdit, QToolBar, QToolButton,
    QVBoxLayout, QWidget,
)

from . import __version__
from .canvas import Canvas
from .document import Document, blank_image, read_image, validate_size, write_image
from .icons import icon

TOOLS = [("pencil", "Pencil", "P"), ("brush", "Brush", "B"),
         ("eraser", "Eraser", "E"), ("fill", "Fill", "F"),
         ("picker", "Pick colour", "I"), ("text", "Text", "T"),
         ("select", "Select", "S"), ("line", "Line", "L"),
         ("arrow", "Arrow", "A"), ("rectangle", "Rectangle", "R"),
         ("ellipse", "Ellipse", "O")]
PALETTE = ["#16191e", "#717780", "#9a4b25", "#e0353a", "#f68420", "#ffcc2e",
           "#22a95a", "#18bec6", "#2781de", "#4c4bbc", "#a742c4", "#ffffff",
           "#d9dce1", "#c79461", "#ff9ba0", "#ffc18b", "#fff19a", "#9de3b0",
           "#a0e5ec", "#a9d4ff", "#bdb9f0", "#e0afe9"]
OPEN_FILTER = "Pictures (*.png *.jpg *.jpeg *.bmp *.webp *.gif *.tif *.tiff);;All files (*)"
SAVE_FILTER = "PNG picture (*.png);;JPEG picture (*.jpg *.jpeg);;BMP picture (*.bmp);;WebP picture (*.webp)"


class Swatch(QPushButton):
    secondary = Signal()

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.RightButton:
            self.secondary.emit()
            event.accept()
        else:
            super().mousePressEvent(event)


class SizeDialog(QDialog):
    def __init__(self, parent, title, width, height, resize=False):
        super().__init__(parent)
        self.setWindowTitle(title)
        self.setMinimumWidth(340)
        self.ratio = width / height
        layout = QFormLayout(self)
        self.width_box = QSpinBox()
        self.height_box = QSpinBox()
        for box, value in [(self.width_box, width), (self.height_box, height)]:
            box.setRange(1, 16384)
            box.setValue(value)
            box.setSuffix(" px")
        layout.addRow("Width", self.width_box)
        layout.addRow("Height", self.height_box)
        self.lock = QCheckBox("Keep proportions")
        self.lock.setChecked(resize)
        layout.addRow(self.lock)
        if resize:
            self.width_box.valueChanged.connect(self._width_changed)
            self.height_box.valueChanged.connect(self._height_changed)
        else:
            self.lock.hide()
        self.transparent = QCheckBox("Transparent background")
        if not resize:
            layout.addRow(self.transparent)
        self.error = QLabel("")
        self.error.setStyleSheet("color:#a32323;")
        self.error.setWordWrap(True)
        layout.addRow(self.error)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self.validate)
        buttons.rejected.connect(self.reject)
        layout.addRow(buttons)

    def _width_changed(self, value):
        if self.lock.isChecked():
            self.height_box.blockSignals(True)
            self.height_box.setValue(max(1, round(value / self.ratio)))
            self.height_box.blockSignals(False)

    def _height_changed(self, value):
        if self.lock.isChecked():
            self.width_box.blockSignals(True)
            self.width_box.setValue(max(1, round(value * self.ratio)))
            self.width_box.blockSignals(False)

    def validate(self):
        try:
            validate_size(*self.values())
        except ValueError as exc:
            self.error.setText(str(exc))
            return
        self.accept()

    def values(self):
        return self.width_box.value(), self.height_box.value()


class TextDialog(QDialog):
    def __init__(self, parent, font):
        super().__init__(parent)
        self.setWindowTitle("Add text")
        self.resize(440, 270)
        layout = QVBoxLayout(self)
        row = QHBoxLayout()
        self.font_box = QFontComboBox()
        self.font_box.setCurrentFont(font)
        self.size_box = QSpinBox()
        self.size_box.setRange(6, 288)
        self.size_box.setValue(font.pointSize())
        self.bold = QCheckBox("Bold")
        self.bold.setChecked(font.bold())
        row.addWidget(self.font_box, 1)
        row.addWidget(self.size_box)
        row.addWidget(self.bold)
        layout.addLayout(row)
        self.editor = QTextEdit()
        self.editor.setAcceptRichText(False)
        self.editor.setPlaceholderText("Type your text here")
        layout.addWidget(self.editor)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)
        self.font_box.currentFontChanged.connect(self.preview)
        self.size_box.valueChanged.connect(self.preview)
        self.bold.toggled.connect(self.preview)
        self.preview()
        self.editor.setFocus()

    def chosen_font(self):
        font = self.font_box.currentFont()
        font.setPointSize(self.size_box.value())
        font.setBold(self.bold.isChecked())
        return font

    def preview(self, *_):
        self.editor.setFont(self.chosen_font())


class PaintWindow(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowIcon(icon("app"))
        self.resize(1220, 820)
        self.setMinimumSize(980, 620)
        self.setAcceptDrops(True)
        self.doc = Document(self)
        self.canvas = Canvas(self.doc)
        self.text_font = QFont("Arial", 24)
        self.tool_actions = {}
        self.last_directory = str(Path.home() / "Pictures")
        if not Path(self.last_directory).is_dir():
            self.last_directory = str(Path.home())
        self._build_actions()
        self._build_menus()
        self._build_toolbar()
        self._build_body()
        self._build_status()
        self.doc.changed.connect(self.update_state)
        self.canvas.selection_changed.connect(self.update_state)
        self.canvas.colour_picked.connect(self.set_colour)
        self.canvas.text_requested.connect(lambda point: self.run_guard(lambda: self.add_text(point)))
        self.canvas.position_changed.connect(self.position_label.setText)
        QApplication.clipboard().dataChanged.connect(self.update_state)
        self.recovery = Path(QStandardPaths.writableLocation(QStandardPaths.StandardLocation.AppLocalDataLocation)) / "recovery.png"
        self.autosave_timer = QTimer(self)
        self.autosave_timer.setInterval(45_000)
        self.autosave_timer.timeout.connect(self.autosave)
        self.autosave_timer.start()
        self.update_colours()
        self.update_state()

    def run_guard(self, callback):
        try:
            return callback()
        except (ValueError, OSError, MemoryError) as exc:
            QMessageBox.warning(self, "Pupster Paint", str(exc))
            return False

    def action(self, label, callback, shortcut=None, name=None):
        action = QAction(icon(name) if name else self.windowIcon(), label, self)
        if shortcut is not None:
            action.setShortcut(shortcut)
        action.triggered.connect(lambda checked=False: self.run_guard(callback))
        self.addAction(action)
        return action

    def _build_actions(self):
        standard = QKeySequence.StandardKey
        self.new_action = self.action("New", self.new_picture, standard.New, "new")
        self.open_action = self.action("Open…", self.open_picture, standard.Open, "open")
        self.save_action = self.action("Save", self.save_picture, standard.Save, "save")
        self.save_as_action = self.action("Save as…", lambda: self.save_picture(True), standard.SaveAs)
        self.undo_action = self.action("Undo", self.undo, standard.Undo, "undo")
        self.redo_action = self.action("Redo", self.redo, standard.Redo, "redo")
        self.copy_action = self.action("Copy", self.copy, standard.Copy)
        self.cut_action = self.action("Cut", lambda: self.copy(True), standard.Cut)
        self.paste_action = self.action("Paste", self.paste, standard.Paste)
        self.delete_action = self.action("Delete selection", self.canvas.delete_selection, QKeySequence("Delete"))
        self.all_action = self.action("Select all", self.select_all, standard.SelectAll)
        self.escape_action = self.action("Cancel selection", self.canvas.cancel_operation, QKeySequence("Escape"))
        self.crop_action = self.action("Crop", self.crop, None, "crop")
        self.resize_action = self.action("Resize", self.resize_picture, None, "resize")
        self.canvas_size_action = self.action("Canvas size…", self.resize_canvas)
        self.rotate_right = self.action("Rotate right 90°", lambda: self.transform(lambda: self.doc.rotate(90)))
        self.rotate_left = self.action("Rotate left 90°", lambda: self.transform(lambda: self.doc.rotate(-90)))
        self.flip_h = self.action("Flip horizontally", lambda: self.transform(lambda: self.doc.flip(True)))
        self.flip_v = self.action("Flip vertically", lambda: self.transform(lambda: self.doc.flip(False)))
        self.fit_action = self.action("Fit to window", self.fit_to_window, QKeySequence("Ctrl+0"))
        self.actual_action = self.action("Actual size (100%)", lambda: self.set_zoom(1), QKeySequence("Ctrl+1"))
        self.zoom_in_action = self.action("Zoom in", lambda: self.step_zoom(1), standard.ZoomIn)
        self.zoom_out_action = self.action("Zoom out", lambda: self.step_zoom(-1), standard.ZoomOut)
        self.tool_group = QActionGroup(self)
        for key, label, shortcut in TOOLS:
            action = self.action(label, lambda tool=key: self.choose_tool(tool), QKeySequence(shortcut), key)
            action.setCheckable(True)
            action.setToolTip(f"{label} ({shortcut})")
            self.tool_group.addAction(action)
            self.tool_actions[key] = action
        self.tool_actions["brush"].setChecked(True)

    def _build_menus(self):
        menu = self.menuBar().addMenu("&File")
        for action in (self.new_action, self.open_action, self.save_action, self.save_as_action):
            menu.addAction(action)
        menu.addSeparator()
        menu.addAction(self.action("Quit", self.close, QKeySequence.StandardKey.Quit))
        menu = self.menuBar().addMenu("&Edit")
        menu.addActions([self.undo_action, self.redo_action])
        menu.addSeparator()
        menu.addActions([self.cut_action, self.copy_action, self.paste_action, self.delete_action, self.all_action])
        menu = self.menuBar().addMenu("&Image")
        menu.addActions([self.crop_action, self.resize_action, self.canvas_size_action])
        menu.addSeparator()
        menu.addActions([self.rotate_right, self.rotate_left, self.flip_h, self.flip_v])
        menu = self.menuBar().addMenu("&View")
        menu.addActions([self.zoom_in_action, self.zoom_out_action, self.actual_action, self.fit_action])
        menu = self.menuBar().addMenu("&Help")
        menu.addAction(self.action("Quick guide", self.quick_guide))
        about = self.action("About Pupster Paint", self.about)
        about.setMenuRole(QAction.MenuRole.AboutRole)
        menu.addAction(about)

    def _build_toolbar(self):
        bar = QToolBar("File controls", self)
        bar.setMovable(False)
        bar.setFloatable(False)
        bar.setIconSize(QSize(22, 22))
        bar.setToolButtonStyle(Qt.ToolButtonStyle.ToolButtonTextBesideIcon)
        badge = QLabel()
        badge.setPixmap(icon("app", 30).pixmap(30, 30))
        badge.setContentsMargins(8, 0, 10, 0)
        bar.addWidget(badge)
        bar.addActions([self.new_action, self.open_action, self.save_action])
        bar.addSeparator()
        bar.addActions([self.undo_action, self.redo_action])
        self.addToolBar(bar)

    def group(self, name, content):
        wrapper = QWidget()
        box = QVBoxLayout(wrapper)
        box.setContentsMargins(10, 3, 10, 3)
        box.setSpacing(3)
        box.addLayout(content, 1)
        caption = QLabel(name)
        caption.setAlignment(Qt.AlignmentFlag.AlignCenter)
        caption.setObjectName("groupCaption")
        box.addWidget(caption)
        return wrapper

    def tool_button(self, action, large=False):
        button = QToolButton()
        button.setDefaultAction(action)
        button.setIconSize(QSize(24 if large else 22, 24 if large else 22))
        button.setToolButtonStyle(Qt.ToolButtonStyle.ToolButtonTextUnderIcon)
        button.setMinimumSize(57 if large else 54, 47)
        return button

    def _build_body(self):
        root = QWidget()
        outer = QVBoxLayout(root)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)
        ribbon = QFrame()
        ribbon.setObjectName("ribbon")
        row = QHBoxLayout(ribbon)
        row.setContentsMargins(2, 3, 2, 3)
        row.setSpacing(0)
        tools = QGridLayout()
        tools.setSpacing(2)
        for index, (key, _, _) in enumerate(TOOLS):
            tools.addWidget(self.tool_button(self.tool_actions[key]), index // 6, index % 6)
        row.addWidget(self.group("Tools", tools))
        size = QVBoxLayout()
        size.setSpacing(5)
        self.width_box = QSpinBox()
        self.width_box.setRange(1, 100)
        self.width_box.setValue(5)
        self.width_box.setSuffix(" px")
        self.width_box.setToolTip("Brush, eraser and shape outline size")
        self.width_box.valueChanged.connect(lambda v: setattr(self.canvas, "brush_width", v))
        self.filled_box = QCheckBox("Fill shape")
        self.filled_box.toggled.connect(lambda v: setattr(self.canvas, "shape_fill", v))
        size.addWidget(QLabel("Size"))
        size.addWidget(self.width_box)
        size.addWidget(self.filled_box)
        size.addStretch()
        row.addWidget(self.group("Options", size))
        image = QGridLayout()
        image.setSpacing(2)
        image.addWidget(self.tool_button(self.crop_action), 0, 0)
        image.addWidget(self.tool_button(self.resize_action), 0, 1)
        rotate_button = QToolButton()
        rotate_button.setText("Rotate")
        rotate_button.setIcon(icon("rotate"))
        rotate_button.setIconSize(QSize(22, 22))
        rotate_button.setMinimumSize(60, 47)
        rotate_button.setToolButtonStyle(Qt.ToolButtonStyle.ToolButtonTextUnderIcon)
        rotate_menu = QMenu(rotate_button)
        rotate_menu.addActions([self.rotate_right, self.rotate_left, self.flip_h, self.flip_v])
        rotate_button.setMenu(rotate_menu)
        rotate_button.setPopupMode(QToolButton.ToolButtonPopupMode.InstantPopup)
        image.addWidget(rotate_button, 1, 0, 1, 2, Qt.AlignmentFlag.AlignCenter)
        row.addWidget(self.group("Image", image))
        colours = QHBoxLayout()
        current = QVBoxLayout()
        self.foreground_button = QPushButton("Colour")
        self.background_button = QPushButton("Background")
        self.foreground_button.clicked.connect(lambda: self.choose_colour(False))
        self.background_button.clicked.connect(lambda: self.choose_colour(True))
        self.foreground_button.setMinimumWidth(84)
        self.background_button.setMinimumWidth(84)
        current.addWidget(self.foreground_button)
        current.addWidget(self.background_button)
        colours.addLayout(current)
        palette = QGridLayout()
        palette.setSpacing(3)
        for index, colour in enumerate(PALETTE):
            swatch = Swatch()
            swatch.setFixedSize(20, 23)
            swatch.setStyleSheet(f"QPushButton {{background:{colour};border:1px solid #9298a2;border-radius:2px;}} QPushButton:hover {{border:2px solid #16191e;}}")
            swatch.setToolTip(f"{colour.upper()}\nClick: drawing colour\nRight-click: background colour")
            swatch.clicked.connect(lambda checked=False, c=colour: self.set_colour(QColor(c), False))
            swatch.secondary.connect(lambda c=colour: self.set_colour(QColor(c), True))
            palette.addWidget(swatch, index // 11, index % 11)
        more = QPushButton("More colours…")
        more.clicked.connect(lambda: self.choose_colour(False))
        palette.addWidget(more, 2, 0, 1, 11)
        colours.addLayout(palette)
        row.addWidget(self.group("Colours", colours))
        row.addStretch()
        outer.addWidget(ribbon)
        self.scroll = QScrollArea()
        self.scroll.setWidgetResizable(False)
        self.scroll.setAlignment(Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignTop)
        self.scroll.setObjectName("workspace")
        self.scroll.setWidget(self.canvas)
        outer.addWidget(self.scroll, 1)
        self.setCentralWidget(root)
        self.setStyleSheet("""
            QMainWindow { background:#f6f7f8; }
            QToolBar { background:#ffffff; border:0; border-bottom:1px solid #d5d8df; spacing:4px; padding:5px; }
            QToolButton { border:1px solid transparent; border-radius:4px; padding:3px; color:#20242b; }
            QToolButton:hover { background:#fff3c4; border-color:#e3bb42; }
            QToolButton:checked { background:#ffe18a; border-color:#c79611; }
            QToolButton:disabled { color:#9197a1; }
            #ribbon { background:#ffffff; border-bottom:1px solid #ced3db; }
            #groupCaption { color:#626973; font-size:11px; }
            #workspace { background:#dfe3e8; border:0; padding:14px; }
            QStatusBar { background:#ffffff; border-top:1px solid #d5d8df; }
            QPushButton { padding:5px 8px; }
            QSpinBox { min-height:25px; }
        """)

    def _build_status(self):
        bar = self.statusBar()
        self.hint_label = QLabel("Brush: drag to draw")
        self.position_label = QLabel("")
        self.dimensions_label = QLabel("")
        bar.addWidget(self.hint_label, 1)
        bar.addPermanentWidget(self.position_label)
        bar.addPermanentWidget(self.dimensions_label)
        minus = QToolButton()
        minus.setText("−")
        minus.setToolTip("Zoom out")
        minus.clicked.connect(lambda: self.step_zoom(-1))
        plus = QToolButton()
        plus.setText("+")
        plus.setToolTip("Zoom in")
        plus.clicked.connect(lambda: self.step_zoom(1))
        self.zoom_box = QComboBox()
        self.zoom_box.addItems(["25%", "50%", "75%", "100%", "150%", "200%", "400%", "800%"])
        self.zoom_box.setCurrentText("100%")
        self.zoom_box.setMinimumWidth(80)
        self.zoom_box.activated.connect(lambda index: self.set_zoom(float(self.zoom_box.itemText(index).rstrip("%")) / 100))
        fit = QToolButton()
        fit.setText("Fit")
        fit.setToolTip("Fit the whole picture in the window")
        fit.clicked.connect(self.fit_to_window)
        for widget in (minus, self.zoom_box, plus, fit):
            bar.addPermanentWidget(widget)

    def update_state(self):
        name = self.doc.path.name if self.doc.path else "Untitled"
        self.setWindowTitle(f"{'* ' if self.doc.dirty else ''}{name} · Pupster Paint")
        self.undo_action.setEnabled(self.doc.can_undo or self.canvas._floating is not None)
        self.redo_action.setEnabled(self.doc.can_redo)
        selected = not self.canvas.selection.isEmpty()
        for action in (self.crop_action, self.cut_action, self.copy_action, self.delete_action):
            action.setEnabled(selected)
        clipboard = QApplication.clipboard().mimeData()
        self.paste_action.setEnabled(bool(clipboard and (clipboard.hasImage() or clipboard.hasUrls())))
        self.dimensions_label.setText(f"{self.doc.image.width():,} × {self.doc.image.height():,} px   ")
        if self.canvas.active_shape is not None:
            self.hint_label.setText("Drag the yellow handles to resize. Drag inside to move. Click outside to finish.")

    def choose_tool(self, tool):
        self.canvas.set_tool(tool)
        self.tool_actions[tool].setChecked(True)
        hints = {"select": "Select: drag a box, then use the handles to resize or drag inside to move. Esc cancels.",
                 "text": "Text: click where you want to add text.",
                 "picker": "Pick colour: click any colour in the picture.",
                 "fill": "Fill: click an area to fill it with colour.",
                 "pencil": "Pencil: draw a crisp, one-pixel line.",
                 "eraser": "Eraser: drag to replace pixels with the background colour."}
        self.hint_label.setText(hints.get(tool, f"{dict((k, label) for k, label, _ in TOOLS)[tool]}: drag to draw. Hold Shift to constrain shapes."))

    def set_colour(self, colour, secondary=False):
        if not colour.isValid():
            return
        if secondary:
            self.canvas.background = QColor(colour)
        else:
            self.canvas.foreground = QColor(colour)
        self.update_colours()

    def choose_colour(self, secondary):
        initial = self.canvas.background if secondary else self.canvas.foreground
        colour = QColorDialog.getColor(initial, self, "Background colour" if secondary else "Drawing colour",
                                       QColorDialog.ColorDialogOption.ShowAlphaChannel)
        self.set_colour(colour, secondary)

    def update_colours(self):
        for button, colour in [(self.foreground_button, self.canvas.foreground),
                               (self.background_button, self.canvas.background)]:
            text = "#ffffff" if colour.lightness() < 120 else "#16191e"
            button.setStyleSheet(f"background:{colour.name()};color:{text};border:1px solid #9da4ad;border-radius:3px;")
            button.setToolTip(f"{colour.name().upper()} · Click to change")

    def set_zoom(self, value):
        self.canvas.set_zoom(value)
        text = f"{round(self.canvas.zoom * 100)}%"
        self.zoom_box.blockSignals(True)
        if self.zoom_box.findText(text) < 0:
            self.zoom_box.addItem(text)
        self.zoom_box.setCurrentText(text)
        self.zoom_box.blockSignals(False)

    def step_zoom(self, direction):
        levels = [.05, .1, .125, .25, .5, .75, 1, 1.5, 2, 3, 4, 6, 8]
        current = self.canvas.zoom
        if direction > 0:
            self.set_zoom(next((v for v in levels if v > current + .001), 8))
        else:
            self.set_zoom(next((v for v in reversed(levels) if v < current - .001), .05))

    def fit_to_window(self):
        space = self.scroll.viewport().size()
        self.set_zoom(min(1, max(1, space.width() - 30) / self.doc.image.width(),
                          max(1, space.height() - 30) / self.doc.image.height()))

    def maybe_save(self):
        self.canvas.finish_operation()
        if not self.doc.dirty:
            return True
        answer = QMessageBox.question(self, "Save your picture?", "Save changes before continuing?",
                                      QMessageBox.StandardButton.Save | QMessageBox.StandardButton.Discard | QMessageBox.StandardButton.Cancel,
                                      QMessageBox.StandardButton.Save)
        if answer == QMessageBox.StandardButton.Save:
            return bool(self.save_picture())
        return answer == QMessageBox.StandardButton.Discard

    def clear_recovery(self):
        try:
            self.recovery.unlink(missing_ok=True)
        except OSError:
            pass

    def new_picture(self):
        dialog = SizeDialog(self, "New picture", 960, 640)
        if dialog.exec() != QDialog.DialogCode.Accepted or not self.maybe_save():
            return
        colour = QColor(Qt.GlobalColor.transparent) if dialog.transparent.isChecked() else QColor("white")
        self.canvas.cancel_operation()
        self.doc.reset(blank_image(*dialog.values(), colour))
        self.clear_recovery()
        self.fit_to_window()

    def open_picture(self, path=None):
        if not path:
            path, _ = QFileDialog.getOpenFileName(self, "Open picture", self.last_directory, OPEN_FILTER)
        if not path:
            return
        image = read_image(path)  # Validate before asking to replace the current document.
        if not self.maybe_save():
            return
        self.canvas.cancel_operation()
        self.doc.reset(image, Path(path))
        self.last_directory = str(Path(path).parent)
        self.clear_recovery()
        self.fit_to_window()

    def save_picture(self, save_as=False):
        self.canvas.finish_operation()
        path = self.doc.path
        if save_as or path is None or path.suffix.lower() not in (".png", ".jpg", ".jpeg", ".bmp", ".webp"):
            proposed = str(path) if path else str(Path(self.last_directory) / "Untitled.png")
            chosen, selected_filter = QFileDialog.getSaveFileName(self, "Save picture", proposed, SAVE_FILTER)
            if not chosen:
                return False
            path = Path(chosen)
            expected = {"PNG": ".png", "JPEG": ".jpg", "BMP": ".bmp", "WebP": ".webp"}
            if not path.suffix:
                path = Path(str(path) + expected[selected_filter.split()[0]])
                if path.exists() and QMessageBox.question(self, "Replace picture?", f"Replace {path.name}?") != QMessageBox.StandardButton.Yes:
                    return False
        self.doc.save(path)
        self.last_directory = str(path.parent)
        self.clear_recovery()
        self.statusBar().showMessage(f"Saved {path.name}", 4000)
        return True

    def undo(self):
        if self.canvas._floating is not None or self.canvas._drawing or self.canvas.adjusting_shape:
            self.canvas.cancel_operation()
        else:
            self.canvas.clear_selection()
            self.doc.undo()

    def redo(self):
        self.canvas.clear_selection()
        self.doc.redo()

    def copy(self, cut=False):
        image = self.canvas.selected_image()
        if image is not None:
            QApplication.clipboard().setImage(image)
            if cut:
                self.canvas.delete_selection()

    def paste(self):
        clipboard = QApplication.clipboard()
        image = clipboard.image()
        if image.isNull():
            mime = clipboard.mimeData()
            if mime and mime.hasUrls():
                for url in mime.urls():
                    if url.isLocalFile():
                        image = read_image(url.toLocalFile())
                        break
        if image.isNull():
            return
        self.canvas.paste_image(image)
        self.tool_actions["select"].setChecked(True)
        self.hint_label.setText("Drag the pasted picture into place. Click outside to keep it, or Esc to cancel.")
        self.update_state()

    def select_all(self):
        self.canvas.select_all()
        self.tool_actions["select"].setChecked(True)

    def crop(self):
        rect = QRect(self.canvas.selection)
        self.canvas.finish_operation()
        self.doc.crop(rect)
        self.canvas.clear_selection()
        self.fit_to_window()

    def transform(self, callback):
        self.canvas.clear_selection()
        callback()

    def resize_picture(self):
        self.canvas.finish_operation()
        dialog = SizeDialog(self, "Resize picture", self.doc.image.width(), self.doc.image.height(), True)
        if dialog.exec() == QDialog.DialogCode.Accepted:
            self.canvas.clear_selection()
            self.doc.resize(*dialog.values())
            self.fit_to_window()

    def resize_canvas(self):
        self.canvas.finish_operation()
        dialog = SizeDialog(self, "Canvas size", self.doc.image.width(), self.doc.image.height())
        if dialog.exec() == QDialog.DialogCode.Accepted:
            self.canvas.clear_selection()
            background = QColor(Qt.GlobalColor.transparent) if dialog.transparent.isChecked() else self.canvas.background
            self.doc.resize_canvas(*dialog.values(), background)
            self.fit_to_window()

    def add_text(self, point):
        dialog = TextDialog(self, self.text_font)
        if dialog.exec() == QDialog.DialogCode.Accepted:
            self.text_font = dialog.chosen_font()
            self.canvas.add_text(point, dialog.editor.toPlainText(), self.text_font)

    def autosave(self):
        if self.doc.dirty and not self.canvas._drawing and not self.canvas.adjusting_shape and self.canvas._floating is None:
            try:
                self.recovery.parent.mkdir(parents=True, exist_ok=True)
                write_image(self.doc.image, self.recovery)
            except (OSError, ValueError, MemoryError):
                self.statusBar().showMessage("Recovery copy could not be saved. Please save your picture.", 5000)

    def offer_recovery(self):
        if not self.recovery.is_file():
            return
        answer = QMessageBox.question(self, "Recover picture?", "An unsaved picture from your last session is available. Open it?",
                                      QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No)
        if answer == QMessageBox.StandardButton.Yes:
            self.doc.reset(read_image(self.recovery))
            self.doc.saved_revision = -1
            self.update_state()
            self.fit_to_window()
        else:
            self.clear_recovery()

    def quick_guide(self):
        QMessageBox.information(self, "Pupster Paint quick guide",
            "Pick a tool, pick a colour, then draw.\n\n"
            "Select: drag a box, then drag its handles to resize or drag inside to move.\n"
            "Text: click the picture, type your words, then press OK.\n"
            "Shapes: after drawing, drag the yellow handles to resize. Lines and arrows have end handles.\n"
            "Hold Shift for squares, circles and straight angles, or to keep proportions while resizing.\n"
            "Click outside or change tools to finish a shape. Use Select to resize an earlier part of the picture.\n"
            "Colours: left-click a swatch for drawing; right-click for the background.\n"
            "Zoom: use the + / − buttons, percentage menu or Fit.\n"
            "Esc cancels a selection or a pasted picture. Undo reverses an edit.\n\n"
            "Save as PNG to keep transparency. JPEG saves with a white background.\n"
            "Pupster Paint works offline. Your pictures stay on your computer.")

    def about(self):
        QMessageBox.about(self, "About Pupster Paint",
            f"<b>Pupster Paint {__version__}</b><br><br>Classic painting. One canvas. Works offline.<br><br>"
            "Made for Pupster.<br>Built with Python and Qt for Python.<br>Third-party notices are included with the app.")

    def dragEnterEvent(self, event):
        if event.mimeData().hasUrls() and any(url.isLocalFile() for url in event.mimeData().urls()):
            event.acceptProposedAction()

    def dropEvent(self, event):
        for url in event.mimeData().urls():
            if url.isLocalFile():
                self.run_guard(lambda: self.open_picture(url.toLocalFile()))
                break
        event.acceptProposedAction()

    def closeEvent(self, event):
        if self.run_guard(self.maybe_save):
            self.clear_recovery()
            event.accept()
        else:
            event.ignore()


class PaintApplication(QApplication):
    file_open = Signal(str)

    def event(self, event):
        if event.type() == QEvent.Type.FileOpen:
            self.file_open.emit(event.file())
            return True
        return super().event(event)


def main(argv=None):
    args = list(sys.argv if argv is None else argv)
    application = PaintApplication(args)
    application.setApplicationName("Pupster Paint")
    application.setOrganizationName("Pupster")
    application.setOrganizationDomain("pupster.co.nz")
    application.setApplicationVersion(__version__)
    application.setStyle("Fusion")
    palette = application.style().standardPalette()
    for role, colour in [(QPalette.ColorRole.Window, "#f6f7f8"),
                         (QPalette.ColorRole.WindowText, "#20242b"),
                         (QPalette.ColorRole.Base, "#ffffff"),
                         (QPalette.ColorRole.Text, "#20242b"),
                         (QPalette.ColorRole.Button, "#f7f8fa"),
                         (QPalette.ColorRole.ButtonText, "#20242b"),
                         (QPalette.ColorRole.Highlight, "#ffcc2e"),
                         (QPalette.ColorRole.HighlightedText, "#16191e")]:
        palette.setColor(role, QColor(colour))
    application.setPalette(palette)
    application.setWindowIcon(icon("app"))
    # PUPSTER_NATIVE_DOCK_1_0_1: update the actual macOS runtime Dock icon.
    from .pupster_dock import apply_dock_icon
    apply_dock_icon()
    QImageReader.setAllocationLimit(256)
    window = PaintWindow()
    application.file_open.connect(lambda path: window.run_guard(lambda: window.open_picture(path)))

    def report_error(kind, value, trace):
        details = "".join(traceback.format_exception(kind, value, trace))
        print(details, file=sys.stderr)
        QMessageBox.critical(window, "Pupster Paint", "This action could not be completed. Your picture is still open.\n\n" + str(value))

    sys.excepthook = report_error
    if "--self-test" in args:
        from .selftest import run_self_test
        try:
            result = run_self_test(window)
            print(json.dumps(result, indent=2))
            return 0
        except Exception:
            traceback.print_exc()
            return 1
    window.show()
    paths = [value for value in args[1:] if not value.startswith("-")]
    if paths:
        QTimer.singleShot(0, lambda: window.run_guard(lambda: window.open_picture(paths[0])))
    else:
        QTimer.singleShot(0, window.fit_to_window)
        QTimer.singleShot(100, lambda: window.run_guard(window.offer_recovery))
    return application.exec()
