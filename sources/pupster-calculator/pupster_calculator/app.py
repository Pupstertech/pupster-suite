"""Pupster's offline calculator window."""
from __future__ import annotations

import argparse
import csv
from pathlib import Path
import sys

from PySide6.QtCore import QEvent, QRectF, QSize, QStandardPaths, Qt
from PySide6.QtGui import QAction, QColor, QFont, QFontDatabase, QFontMetrics, QIcon, QKeySequence, QPainter, QPalette, QPixmap
from PySide6.QtWidgets import (
    QApplication, QComboBox, QFrame, QGridLayout, QHBoxLayout,
    QLabel, QLineEdit, QListWidget, QListWidgetItem, QMainWindow, QMessageBox,
    QPushButton, QScrollArea, QSizePolicy, QStyle, QStyledItemDelegate, QTabWidget,
    QVBoxLayout, QWidget, QFileDialog,
)

from . import __version__
from .engine import BusinessResult, CalculationError, business, calculate, money, plain
from .history import History


def app_icon(size: int = 256) -> QIcon:
    """Use the supplied Pupster P for the header, window and runtime Dock icon."""
    # PUPSTER_OFFICIAL_BRAND_1_0_1: retain the existing size-compatible API.
    result = QIcon(str(Path(__file__).with_name("pupster-brand.png")))
    if result.isNull():
        raise RuntimeError("The Pupster Calculator logo resource is missing.")
    return result


STYLE = """
QMainWindow, QWidget#main { background:#111216; color:#f5f5f7; }
QWidget { color:#f5f5f7; font-size:14px; }
QLabel { background:transparent; }
QLabel#title { font-size:23px; font-weight:600; }
QLabel#brand { color:#a3a6af; font-size:10px; font-weight:600; }
QLabel#caption { color:#ffd43b; font-size:10px; font-weight:600; }
QLabel#historyTitle { font-size:18px; font-weight:600; }
QLabel#muted, QLabel#working { color:#a3a8b4; }
QLabel#working { font-size:13px; }
QLabel#hint { color:#858b97; font-size:11px; }
QLabel#fieldLabel { color:#b0b5c0; font-size:12px; }
QLabel#error { color:#ffaaa2; font-size:12px; padding:3px; }
QFrame#displayCard { background:#191b22; border:1px solid #272a34; border-radius:20px; }
QFrame#resultCard { background:#1b1d24; border:1px solid #39382b; border-radius:18px; }
QLineEdit { background:#1c1e26; color:#f5f5f7; border:1px solid #30333e; border-radius:12px; padding:11px 13px; selection-background-color:#ffd43b; selection-color:#111216; }
QLineEdit:focus { border-color:#bfa335; }
QLineEdit#display { border:0; background:transparent; padding:0; font-size:52px; font-weight:500; }
QPushButton { background:#24262e; color:#f5f5f7; border:1px solid #30323c; border-radius:12px; padding:10px 14px; }
QPushButton:hover { background:#30333d; border-color:#454956; }
QPushButton:pressed { background:#383c47; border-color:#ffd43b; }
QPushButton:focus { border:1px solid #ffd43b; }
QPushButton:disabled { color:#727783; background:#1b1d24; border-color:#282a33; }
QPushButton#key { font-size:25px; padding:5px; border:0; border-radius:15px; }
QPushButton#key[function="true"] { background:#1d1f27; color:#b7bdca; font-size:20px; }
QPushButton#key[function="true"]:hover { background:#2c2f3a; color:#ffffff; }
QPushButton#key[function="true"]:pressed { background:#353946; color:#ffffff; }
QPushButton#key[clear="true"] { color:#ffd43b; }
QPushButton#key[operator="true"] { background:#2b281b; color:#ffd43b; font-size:28px; }
QPushButton#key[operator="true"]:hover { background:#3a3420; }
QPushButton#key[operator="true"]:pressed { background:#4b4025; }
QPushButton[primary="true"], QPushButton#key[primary="true"] { background:#ffd43b; color:#111216; border:0; font-weight:600; }
QPushButton[primary="true"]:hover, QPushButton#key[primary="true"]:hover { background:#ffe16b; }
QPushButton[primary="true"]:pressed, QPushButton#key[primary="true"]:pressed { background:#e6b923; }
QPushButton#key[primary="true"] { font-size:30px; }
QPushButton#small { font-size:11px; padding:8px 10px; border-radius:10px; }
QPushButton#copyButton { background:transparent; color:#adb3bf; border:0; border-radius:7px; padding:4px 8px; font-size:11px; }
QPushButton#copyButton:hover { background:#2c2f39; color:#ffffff; }
QPushButton#historyToggle { font-size:12px; padding:9px 13px; border-radius:12px; background:#1c1e25; border:1px solid #30333e; color:#c2c6cf; }
QPushButton#historyToggle:hover { background:#2a2d36; color:#ffffff; }
QPushButton#historyToggle:checked { background:#ffd43b; color:#111216; border-color:#ffd43b; }
QTabWidget::pane { border:0; }
QTabBar { background:#1b1d24; border:1px solid #292c35; border-radius:15px; }
QTabBar::tab { margin:4px; padding:10px 18px; background:transparent; border:0; border-radius:11px; color:#a0a6b2; font-size:13px; }
QTabBar::tab:selected { background:#ffd43b; color:#111216; font-weight:600; }
QTabBar::tab:hover:!selected { background:#292c36; color:#ffffff; }
QComboBox { background:#1c1e26; color:#f5f5f7; border:1px solid #30333e; border-radius:12px; padding:12px 14px; }
QComboBox:focus { border-color:#bfa335; }
QComboBox::drop-down { border:0; width:32px; }
QComboBox::down-arrow { image:url("@CHEVRON@"); width:12px; height:8px; }
QComboBox QAbstractItemView { background:#24262e; color:#f5f5f7; border:1px solid #444852; selection-background-color:#ffd43b; selection-color:#111216; padding:5px; outline:0; }
QScrollArea, QScrollArea > QWidget > QWidget { background:#111216; border:0; }
QScrollBar:vertical { background:transparent; width:6px; margin:2px 0; }
QScrollBar::handle:vertical { background:#414551; border-radius:3px; min-height:32px; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height:0; }
QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical { background:transparent; }
QFrame#historyPanel { border-left:1px solid #292c35; background:#15171d; }
QListWidget { border:0; background:transparent; outline:0; }
QLabel#answer { color:#ffd43b; font-size:40px; font-weight:600; }
QStatusBar { background:#111216; color:#858b97; border:0; font-size:10px; padding:2px 14px 5px; }
QStatusBar::item { border:0; }
QMenuBar { background:#111216; color:#9da3af; padding:2px 10px; font-size:11px; }
QMenuBar::item { background:transparent; padding:3px 7px; }
QMenuBar::item:selected { background:#2b2e38; color:#ffffff; border-radius:5px; }
QMenu { background:#24262e; color:#f5f5f7; border:1px solid #414551; padding:6px; }
QMenu::item { padding:8px 18px; border-radius:5px; }
QMenu::item:selected { background:#ffd43b; color:#111216; }
QToolTip { background:#292c35; color:#f5f5f7; border:1px solid #454956; padding:6px; }
""".replace("@CHEVRON@", (Path(__file__).resolve().parent / "assets/chevron-down.svg").as_posix())


class ModeTabs(QTabWidget):
    """Keep the two mode tabs the full width of the calculator column."""
    def resizeEvent(self, event):
        self.tabBar().setFixedWidth(self.width())
        super().resizeEvent(event)


class InlineError(QLabel):
    """Reserve space for feedback only when there is feedback to show."""
    def __init__(self):
        super().__init__("", objectName="error")
        self.setWordWrap(True)
        self.hide()

    def setText(self, text):
        super().setText(text)
        self.setVisible(bool(text))

    def clear(self):
        self.setText("")


class HistoryDelegate(QStyledItemDelegate):
    """Draw a quiet expression and a prominent, selectable result."""
    def sizeHint(self, option, index):
        return QSize(200, 92)

    def paint(self, painter, option, index):
        painter.save()
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)
        painter.setClipRect(option.rect)
        selected = bool(option.state & QStyle.StateFlag.State_Selected)
        hovered = bool(option.state & QStyle.StateFlag.State_MouseOver)
        card = QRectF(option.rect).adjusted(1, 4, -1, -4)
        painter.setPen(Qt.PenStyle.NoPen)
        painter.setBrush(QColor("#32302a" if selected else "#272a33" if hovered else "#1e2028"))
        painter.drawRoundedRect(card, 13, 13)
        expression = str(index.data(Qt.ItemDataRole.UserRole + 1) or "")
        expression = expression.replace("*", "×").replace("/", "÷")
        value = str(index.data(Qt.ItemDataRole.UserRole + 2) or "")
        font = QFont(option.font)
        font.setPixelSize(12)
        painter.setFont(font)
        painter.setPen(QColor("#b0b5c0"))
        width = max(0, int(card.width()) - 28)
        expression = QFontMetrics(font).elidedText(expression, Qt.TextElideMode.ElideMiddle, width)
        painter.drawText(card.adjusted(14, 12, -14, -48), Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignVCenter, expression)
        font.setPixelSize(24 if len(value) <= 16 else 18 if len(value) <= 23 else 14)
        font.setWeight(QFont.Weight.DemiBold)
        painter.setFont(font)
        painter.setPen(QColor("#ffd43b" if index.row() == 0 or selected else "#f5f5f7"))
        value = QFontMetrics(font).elidedText(value, Qt.TextElideMode.ElideMiddle, width)
        painter.drawText(card.adjusted(14, 36, -14, -10), Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignVCenter, value)
        painter.restore()


class CalculatorWindow(QMainWindow):
    def __init__(self, history_path: Path | None):
        super().__init__()
        self.setWindowTitle("Pupster Calculator")
        self.setWindowIcon(app_icon())
        self.setMinimumSize(440, 740)
        self.resize(480, 800)
        self.history = History(history_path)
        self.just_evaluated = False
        self.last_value = None
        self.business_result: BusinessResult | None = None
        self.buttons: dict[str, QPushButton] = {}
        self.setStyleSheet(STYLE)

        root = QWidget(objectName="main")
        self.setCentralWidget(root)
        outer = QHBoxLayout(root)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)
        main = QWidget()
        main.setMinimumWidth(438)
        outer.addWidget(main, 1)
        layout = QVBoxLayout(main)
        layout.setContentsMargins(20, 20, 20, 10)
        layout.setSpacing(16)

        heading = QHBoxLayout()
        logo = QLabel()
        logo.setPixmap(app_icon(42).pixmap(42, 42))
        heading.addWidget(logo)
        heading.addSpacing(5)
        titles = QVBoxLayout()
        titles.setSpacing(1)
        brand = QLabel("PUPSTER", objectName="brand")
        brand_font = brand.font()
        brand_font.setLetterSpacing(QFont.SpacingType.AbsoluteSpacing, 1.8)
        brand.setFont(brand_font)
        titles.addWidget(brand)
        titles.addWidget(QLabel("Calculator", objectName="title"))
        heading.addLayout(titles)
        heading.addStretch()
        self.history_toggle = QPushButton("History", objectName="historyToggle")
        self.history_toggle.setCheckable(True)
        self.history_toggle.setToolTip("Show or hide your saved calculations")
        self.history_toggle.clicked.connect(self.toggle_history)
        heading.addWidget(self.history_toggle)
        layout.addLayout(heading)

        self.tabs = ModeTabs()
        self.tabs.tabBar().setExpanding(True)
        self.tabs.tabBar().setDrawBase(False)
        self.tabs.addTab(self._calculator_page(), "Calculator")
        self.tabs.addTab(self._business_page(), "Business")
        self.tabs.currentChanged.connect(self._tab_changed)
        layout.addWidget(self.tabs, 1)
        outer.addWidget(self._history_panel())
        self.history_panel.hide()
        self._menus()
        self.statusBar().showMessage(self.history.error or "Works offline  ·  Saved on this device")
        self.refresh_history()
        self.display.setFocus()

    def _calculator_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(0, 16, 0, 0)
        layout.setSpacing(12)
        card = QFrame(objectName="displayCard")
        card_layout = QVBoxLayout(card)
        card_layout.setContentsMargins(18, 11, 18, 14)
        card_layout.setSpacing(2)
        card_heading = QHBoxLayout()
        card_heading.addWidget(QLabel("RESULT", objectName="caption"))
        card_heading.addStretch()
        copy_button = QPushButton("Copy", objectName="copyButton")
        copy_button.setAccessibleName("Copy result")
        copy_button.clicked.connect(self.copy_result)
        card_heading.addWidget(copy_button)
        card_layout.addLayout(card_heading)
        self.working = QLabel(" ", objectName="working")
        self.working.setAlignment(Qt.AlignmentFlag.AlignRight)
        self.working.setWordWrap(True)
        card_layout.addWidget(self.working)
        self.display = QLineEdit("0", objectName="display")
        self.display.setAccessibleName("Calculation")
        self.display.setAlignment(Qt.AlignmentFlag.AlignRight)
        self.display.setMaxLength(512)
        self.display.returnPressed.connect(self.evaluate)
        self.display.textEdited.connect(self._edited)
        self.display.installEventFilter(self)
        card_layout.addWidget(self.display)
        layout.addWidget(card)

        self.error = InlineError()
        layout.addWidget(self.error)

        grid = QGridLayout()
        grid.setSpacing(8)
        rows = (("%", "√", "x²", "⌫"), ("C", "(", ")", "÷"),
                ("7", "8", "9", "×"), ("4", "5", "6", "−"),
                ("1", "2", "3", "+"), ("±", "0", ".", "="))
        names = {"⌫": "Backspace", "√": "Square root", "x²": "Square", "±": "Change sign",
                 "C": "Clear", "=": "Equals", "%": "Percentage"}
        for r, row in enumerate(rows):
            for c, text in enumerate(row):
                button = QPushButton(text, objectName="key")
                button.setMinimumHeight(44)
                button.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Expanding)
                button.setFocusPolicy(Qt.FocusPolicy.NoFocus)
                button.setAccessibleName(names.get(text, text))
                if text == "=":
                    button.setProperty("primary", True)
                elif text in ("÷", "×", "−", "+"):
                    button.setProperty("operator", True)
                elif r < 2 or text == "±":
                    button.setProperty("function", True)
                if text == "C":
                    button.setProperty("clear", True)
                button.clicked.connect(lambda checked=False, key=text: self.press(key))
                grid.addWidget(button, r, c)
                self.buttons[text] = button
            grid.setRowStretch(r, 1)
        for c in range(4):
            grid.setColumnStretch(c, 1)
        layout.addLayout(grid, 1)
        hint = QLabel("ENTER  calculate       ESC  clear", objectName="hint")
        hint.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(hint)
        return page

    def _business_page(self) -> QWidget:
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(0, 16, 0, 0)
        layout.setSpacing(12)
        self.mode = QComboBox()
        self.mode.setAccessibleName("Business calculation")
        self.mode.addItems(["GST", "Discount", "Profit margin", "Markup"])
        layout.addWidget(self.mode)

        form = QGridLayout()
        form.setHorizontalSpacing(12)
        form.setVerticalSpacing(8)
        form.setColumnStretch(0, 3)
        form.setColumnStretch(1, 2)
        self.amount_label = QLabel("Amount (NZD)", objectName="fieldLabel")
        self.amount_input = QLineEdit()
        self.amount_input.setPlaceholderText("e.g. 100.00")
        self.amount_input.setMaxLength(80)
        self.amount_input.setAccessibleName("Business amount in New Zealand dollars")
        form.addWidget(self.amount_label, 0, 0)
        form.addWidget(self.amount_input, 1, 0)
        self.rate_label = QLabel("GST rate (%)", objectName="fieldLabel")
        self.rate_input = QLineEdit("15")
        self.rate_input.setMaxLength(40)
        self.rate_input.setAccessibleName("Percentage")
        form.addWidget(self.rate_label, 0, 1)
        form.addWidget(self.rate_input, 1, 1)
        layout.addLayout(form)
        self.gst_direction = QComboBox()
        self.gst_direction.addItems(["Add GST to this amount", "GST is already included"])
        self.gst_direction.setAccessibleName("Add or remove GST")
        layout.addWidget(self.gst_direction)
        self.business_hint = QLabel("Shows the price before GST, the GST amount and the total.", objectName="muted")
        self.business_hint.setWordWrap(True)
        layout.addWidget(self.business_hint)
        use_total = QPushButton("Use calculator amount", objectName="small")
        use_total.clicked.connect(self.use_calculator_amount)
        actions = QHBoxLayout()
        actions.setSpacing(10)
        actions.addWidget(use_total)
        calculate_button = QPushButton("Calculate")
        calculate_button.setProperty("primary", True)
        calculate_button.setMinimumHeight(44)
        calculate_button.clicked.connect(self.calculate_business)
        actions.addWidget(calculate_button, 1)
        layout.addLayout(actions)
        self.business_error = InlineError()
        layout.addWidget(self.business_error)

        self.result_card = QFrame(objectName="resultCard")
        result_layout = QVBoxLayout(self.result_card)
        result_layout.setContentsMargins(18, 16, 18, 16)
        result_layout.setSpacing(9)
        self.result_title = QLabel("Result", objectName="muted")
        self.result_value = QLabel("", objectName="answer")
        self.result_value.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        result_layout.addWidget(self.result_title)
        result_layout.addWidget(self.result_value)
        self.result_details = QVBoxLayout()
        result_layout.addLayout(self.result_details)
        copy = QPushButton("Copy breakdown", objectName="small")
        copy.clicked.connect(self.copy_business)
        result_layout.addWidget(copy, 0, Qt.AlignmentFlag.AlignLeft)
        self.result_card.hide()
        layout.addWidget(self.result_card)
        layout.addStretch(1)
        self.mode.currentTextChanged.connect(self._business_mode_changed)
        self.amount_input.returnPressed.connect(self.calculate_business)
        self.rate_input.returnPressed.connect(self.calculate_business)
        self.amount_input.textChanged.connect(self._invalidate_business)
        self.rate_input.textChanged.connect(self._invalidate_business)
        self.gst_direction.currentIndexChanged.connect(self._invalidate_business)
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        scroll.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        scroll.setWidget(page)
        return scroll

    def _history_panel(self) -> QFrame:
        self.history_panel = QFrame(objectName="historyPanel")
        self.history_panel.setFixedWidth(280)
        layout = QVBoxLayout(self.history_panel)
        layout.setContentsMargins(18, 26, 18, 14)
        layout.setSpacing(14)
        layout.addWidget(QLabel("History", objectName="historyTitle"))
        label = QLabel("Double-click a result to use it.", objectName="muted")
        label.setWordWrap(True)
        layout.addWidget(label)
        self.history_list = QListWidget()
        self.history_list.setAccessibleName("Saved calculations")
        self.history_list.setWordWrap(True)
        self.history_list.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self.history_list.setItemDelegate(HistoryDelegate(self.history_list))
        self.history_list.setMouseTracking(True)
        self.history_list.itemDoubleClicked.connect(self.reuse_history)
        layout.addWidget(self.history_list, 1)
        self.history_empty = QLabel("Your calculations will appear here.", objectName="muted")
        self.history_empty.setWordWrap(True)
        layout.addWidget(self.history_empty)
        actions = QHBoxLayout()
        export = QPushButton("Export CSV", objectName="small")
        export.clicked.connect(self.export_history)
        clear = QPushButton("Clear history", objectName="small")
        clear.clicked.connect(self.clear_history)
        actions.addWidget(export)
        actions.addWidget(clear)
        layout.addLayout(actions)
        return self.history_panel

    def _menus(self) -> None:
        edit = self.menuBar().addMenu("Edit")
        copy = QAction("Copy result", self)
        copy.setShortcut(QKeySequence("Ctrl+Shift+C"))
        copy.triggered.connect(self.copy_active)
        edit.addAction(copy)
        clear = QAction("Clear calculation", self)
        clear.setShortcut(QKeySequence("Escape"))
        clear.triggered.connect(self.clear)
        edit.addAction(clear)
        view = self.menuBar().addMenu("View")
        history = QAction("Show / hide history", self)
        history.setShortcut(QKeySequence("Ctrl+H"))
        history.triggered.connect(self.history_toggle.click)
        view.addAction(history)
        help_menu = self.menuBar().addMenu("Help")
        shortcuts = QAction("Using the calculator", self)
        shortcuts.triggered.connect(lambda: QMessageBox.information(self, "Using Pupster Calculator",
            "Type a calculation or use the buttons. Press Enter for the answer.\n\n"
            "Multiplication and division happen before addition and subtraction. Use brackets to group a sum.\n\n"
            "Percentages: 200 + 10% = 220; 200 × 10% = 20.\n\n"
            "Business amounts use NZD and round to the nearest cent. Margin is profit as a percentage of selling price. Markup is profit as a percentage of cost.\n\n"
            "History is kept on this computer. The app does not need an account or internet connection."))
        help_menu.addAction(shortcuts)
        about = QAction("About Pupster Calculator", self)
        about.triggered.connect(lambda: QMessageBox.about(self, "Pupster Calculator",
            f"Pupster Calculator {__version__}\n\nSimple maths and everyday business calculations.\nWorks offline. Third-party notices and source are included with the app package."))
        help_menu.addAction(about)

    def eventFilter(self, obj, event):
        if obj is self.display and event.type() == QEvent.Type.KeyPress:
            if event.key() == Qt.Key.Key_Equal:
                self.evaluate()
                return True
            modifiers = event.modifiers()
            if self.just_evaluated and not modifiers & (Qt.KeyboardModifier.ControlModifier | Qt.KeyboardModifier.MetaModifier):
                text = event.text()
                if text and text in "0123456789.(":
                    self.display.clear()
                else:
                    self.display.deselect()
                    self.display.setCursorPosition(len(self.display.text()))
                self.just_evaluated = False
        return super().eventFilter(obj, event)

    def _edited(self, *_):
        self.just_evaluated = False
        self.error.clear()
        self.working.setText(" ")
        self._fit_display()

    def _fit_display(self):
        size = 52 if len(self.display.text()) < 12 else 36 if len(self.display.text()) < 19 else 24
        self.display.setStyleSheet(f"font-size:{size}px;")

    def press(self, key: str):
        if key == "=":
            self.evaluate()
            return
        if key == "C":
            self.clear()
            return
        self.error.clear()
        self.display.setFocus()
        text = self.display.text()
        if key in ("√", "x²", "±"):
            try:
                value = calculate(text)
                expression = (f"sqrt({plain(value)})" if key == "√" else
                              f"({plain(value)})*({plain(value)})" if key == "x²" else f"-({plain(value)})")
                self.display.setText(expression)
                self.just_evaluated = False
                self.evaluate()
            except CalculationError as error:
                self.error.setText(str(error))
            return
        if key == "⌫":
            self.display.deselect()
            if self.just_evaluated:
                self.display.setCursorPosition(len(text))
            self.display.backspace()
            if not self.display.text():
                self.display.setText("0")
        else:
            if self.just_evaluated and (key.isdigit() or key in (".", "(")):
                self.display.setText("")
            elif self.just_evaluated:
                self.display.deselect()
                self.display.setCursorPosition(len(text))
            if self.display.text() == "0" and (key.isdigit() or key == "("):
                self.display.setText("")
            self.display.insert("-" if key == "−" else "*" if key == "×" else "/" if key == "÷" else key)
        self._edited()

    def clear(self):
        if self.tabs.currentIndex() == 1:
            self.amount_input.clear()
            self.business_error.clear()
            self.amount_input.setFocus()
            return
        self.display.setText("0")
        self.display.setCursorPosition(1)
        self.last_value = None
        self._edited()
        self.display.setFocus()

    def evaluate(self):
        if self.just_evaluated:
            return self.last_value
        expression = self.display.text()
        try:
            value = calculate(expression)
        except CalculationError as error:
            self.error.setText(str(error))
            return None
        self.last_value = value
        self.working.setText(expression.replace("*", "×").replace("/", "÷") + " =")
        self.working.setToolTip(expression)
        self.display.setText(plain(value))
        self.display.setCursorPosition(len(self.display.text()))
        self.just_evaluated = True
        self.error.clear()
        self._fit_display()
        self.history.add(expression, plain(value), plain(value))
        self.refresh_history()
        return value

    def copy_result(self):
        try:
            value = calculate(self.display.text())
        except CalculationError as error:
            self.error.setText(str(error))
            return
        QApplication.clipboard().setText(plain(value))
        self.statusBar().showMessage("Result copied", 3000)

    def copy_active(self):
        self.copy_business() if self.tabs.currentIndex() == 1 else self.copy_result()

    def _tab_changed(self, index: int):
        (self.display if index == 0 else self.amount_input).setFocus()

    def _invalidate_business(self, *_):
        self.business_result = None
        self.result_card.hide()
        self.business_error.clear()

    def _business_mode_changed(self, mode: str):
        self.gst_direction.setVisible(mode == "GST")
        self.amount_label.setText("Amount (NZD)" if mode == "GST" else "Price (NZD)" if mode == "Discount" else "Cost (NZD)")
        self.rate_label.setText("GST rate (%)" if mode == "GST" else "Discount (%)" if mode == "Discount" else "Margin (%)" if mode == "Profit margin" else "Markup (%)")
        self.rate_input.setText("15" if mode == "GST" else "20")
        hints = {"GST": "Shows the price before GST, the GST amount and the total.",
                 "Discount": "Find the sale price and how much you save.",
                 "Profit margin": "Profit as a share of the selling price. Use costs before GST for a price before GST.",
                 "Markup": "The percentage added to your cost. Use costs before GST for a price before GST."}
        self.business_hint.setText(hints[mode])
        self._invalidate_business()

    def use_calculator_amount(self):
        try:
            self.amount_input.setText(plain(calculate(self.display.text())))
        except CalculationError:
            self.business_error.setText("Finish a valid sum in the Calculator tab first.")

    def calculate_business(self):
        try:
            result = business(self.mode.currentText(), self.amount_input.text(), self.rate_input.text(),
                              included=self.gst_direction.currentIndex() == 1)
        except CalculationError as error:
            self._invalidate_business()
            self.business_error.setText(str(error))
            return None
        self.business_result = result
        self.business_error.clear()
        self.result_title.setText(result.title)
        self.result_value.setText(money(result.value))
        self.result_value.setStyleSheet("font-size:23px;" if len(money(result.value)) > 18 else "font-size:40px;")
        while self.result_details.count():
            item = self.result_details.takeAt(0)
            if item.layout():
                while item.layout().count():
                    child = item.layout().takeAt(0)
                    if child.widget():
                        child.widget().deleteLater()
        for name, value in result.rows:
            row = QHBoxLayout()
            row.addWidget(QLabel(name, objectName="muted"))
            row.addStretch()
            label = QLabel(value)
            label.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
            row.addWidget(label)
            self.result_details.addLayout(row)
        self.result_card.show()
        self.history.add(result.description, plain(result.value), money(result.value))
        self.refresh_history()
        return result

    def copy_business(self):
        result = self.business_result
        if result is None:
            self.business_error.setText("Calculate an amount first.")
            return
        lines = [result.description, f"{result.title}: {money(result.value)}"]
        lines.extend(f"{name}: {value}" for name, value in result.rows if name != result.title)
        QApplication.clipboard().setText("\n".join(lines))
        self.statusBar().showMessage("Breakdown copied", 3000)

    def toggle_history(self, checked: bool):
        desired_width = self.width() + (280 if checked else -280)
        self.history_panel.setVisible(checked)
        self.setMinimumWidth(720 if checked else 440)
        self.resize(desired_width, self.height())

    def refresh_history(self):
        self.history_list.clear()
        for entry in self.history.items:
            item = QListWidgetItem(f"{entry['expression']}\n= {entry['display']}")
            item.setData(Qt.ItemDataRole.UserRole, entry["value"])
            item.setData(Qt.ItemDataRole.UserRole + 1, entry["expression"])
            item.setData(Qt.ItemDataRole.UserRole + 2, entry["display"])
            item.setToolTip(entry["time"])
            self.history_list.addItem(item)
        self.history_empty.setVisible(not self.history.items)
        if self.history.error:
            self.statusBar().showMessage(self.history.error)

    def reuse_history(self, item):
        try:
            value = calculate(item.data(Qt.ItemDataRole.UserRole))
        except CalculationError:
            self.statusBar().showMessage("That saved result could not be used.", 4000)
            return
        self.tabs.setCurrentIndex(0)
        self.display.setText(plain(value))
        self.display.setCursorPosition(len(self.display.text()))
        self.last_value = value
        self.just_evaluated = True
        self.working.setText("From history")
        self.error.clear()
        self._fit_display()

    def export_history(self):
        if not self.history.items:
            self.statusBar().showMessage("There is no history to export yet.", 3000)
            return
        path, _ = QFileDialog.getSaveFileName(self, "Export calculation history", "Pupster-Calculations.csv", "CSV files (*.csv)")
        if not path:
            return
        if not path.lower().endswith(".csv"):
            path += ".csv"
        try:
            with open(path, "w", encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(["Time", "Calculation", "Result"])
                for entry in reversed(self.history.items):
                    expression = entry["expression"]
                    if expression.startswith(("=", "+", "-", "@", "\t", "\r")):
                        expression = "'" + expression
                    writer.writerow([entry["time"], expression, entry["value"]])
            self.statusBar().showMessage("History exported", 3000)
        except OSError:
            QMessageBox.warning(self, "Export stopped", "That file could not be saved. Choose a writable folder.")

    def clear_history(self):
        answer = QMessageBox.question(self, "Clear history", "Delete the saved calculations on this computer?",
                                      QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
                                      QMessageBox.StandardButton.No)
        if answer == QMessageBox.StandardButton.Yes:
            self.history.clear()
            self.refresh_history()
            self.statusBar().showMessage(self.history.error or "History cleared", 3000)


def create_application() -> QApplication:
    app = QApplication.instance() or QApplication(sys.argv[:1])
    app.setOrganizationName("Pupster")
    app.setApplicationName("Pupster Calculator")
    app.setApplicationVersion(__version__)
    app.setStyle("Fusion")
    app.setWindowIcon(app_icon())
    # PUPSTER_NATIVE_DOCK_1_0_1: update the actual macOS runtime Dock icon.
    from .pupster_dock import apply_dock_icon
    apply_dock_icon()
    palette = app.palette()
    for role, color in [(QPalette.ColorRole.Window, "#111216"), (QPalette.ColorRole.WindowText, "#f5f5f7"),
                        (QPalette.ColorRole.Base, "#1c1e26"), (QPalette.ColorRole.AlternateBase, "#24262e"),
                        (QPalette.ColorRole.Text, "#f5f5f7"), (QPalette.ColorRole.PlaceholderText, "#969daa"),
                        (QPalette.ColorRole.Button, "#24262e"), (QPalette.ColorRole.ButtonText, "#f5f5f7"),
                        (QPalette.ColorRole.Highlight, "#ffd43b"), (QPalette.ColorRole.HighlightedText, "#111216"),
                        (QPalette.ColorRole.ToolTipBase, "#292c35"), (QPalette.ColorRole.ToolTipText, "#f5f5f7"),
                        (QPalette.ColorRole.Link, "#ffd43b")]:
        palette.setColor(role, QColor(color))
    app.setPalette(palette)
    font = app.font()
    families = set(QFontDatabase.families())
    for family in ("Inter", "SF Pro Text", "SF Pro Display", "Segoe UI", "Noto Sans", "DejaVu Sans"):
        if family in families:
            font.setFamily(family)
            break
    font.setPointSize(11)
    app.setFont(font)
    return app


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Pupster Calculator")
    parser.add_argument("--self-test", action="store_true", help="Check arithmetic and the desktop window without saving history")
    args = parser.parse_args(argv)
    app = create_application()
    if args.self_test:
        from .selftest import run
        return run(app)
    location = Path(QStandardPaths.writableLocation(QStandardPaths.StandardLocation.AppDataLocation))
    window = CalculatorWindow(location / "history.json")
    window.show()
    return app.exec()
