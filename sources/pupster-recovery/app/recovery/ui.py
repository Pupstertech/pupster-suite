"""Native Qt desktop interface matching the agreed file-list/preview layout."""
from dataclasses import asdict, replace
from datetime import datetime
import json
import os
from pathlib import Path
import queue
import shutil
import threading
import traceback
import sys
import zipfile
import xml.etree.ElementTree as ET

from PySide6.QtCore import (QAbstractTableModel, QModelIndex, QObject, QRunnable,
                           QSortFilterProxyModel, Qt, QThreadPool, QTimer, QUrl, Signal, QSize)
from PySide6.QtGui import QAction, QColor, QDesktopServices, QFont, QIcon, QPixmap
from PySide6.QtWidgets import (QAbstractItemView, QApplication, QButtonGroup, QCheckBox,
    QComboBox, QDialog, QDialogButtonBox, QFileDialog, QFormLayout, QFrame, QGridLayout,
    QGroupBox, QHBoxLayout, QHeaderView, QLabel, QLineEdit, QListWidget, QListWidgetItem,
    QMainWindow, QMessageBox, QPlainTextEdit, QProgressBar, QPushButton, QRadioButton,
    QScrollArea, QSizePolicy, QSplitter, QStackedWidget, QStyle, QTableView, QTableWidget,
    QTableWidgetItem, QToolBar, QTreeWidget, QTreeWidgetItem, QVBoxLayout, QWidget)

from . import __version__, APP_NAME
from .classify import CATEGORIES
from .drives import discover_drives, validate_destination
from .models import Drive, FileRecord, JobConfig, human_size
from .store import Store, safe_job_path
from .worker import RecoverySession, copy_atomic, output_folder

STYLE = """
QMainWindow, QDialog { background: #f4f6f9; }
QWidget { font-family: 'Segoe UI', 'DejaVu Sans'; font-size: 13px; color: #202c3d; }
QToolBar { background: #ffffff; border: 0; border-bottom: 1px solid #dce2ea; spacing: 12px; padding: 8px 14px; }
QToolBar QToolButton { padding: 7px 10px; border-radius: 4px; }
QToolBar QToolButton:hover { background: #edf3fb; }
QPushButton { background: #fff; border: 1px solid #cbd4e0; border-radius: 4px; padding: 8px 15px; min-height: 18px; }
QPushButton:hover { background: #edf3fb; border-color: #8ba6c8; }
QPushButton:disabled { color: #94a0b0; background: #f2f4f7; border-color: #e0e5ec; }
QPushButton[primary="true"] { color: #fff; background: #0867d5; border-color: #0867d5; font-weight: 600; }
QPushButton[primary="true"]:hover { background: #0056b8; }
QPushButton[primary="true"]:disabled { background: #9fbce0; border-color: #9fbce0; }
QLabel[heading="true"] { font-size: 25px; font-weight: 600; color: #152137; }
QLabel[muted="true"] { color: #65748a; }
QLabel[notice="true"] { background: #eaf3ff; color: #245b96; border: 1px solid #d7e6fa; border-radius: 4px; padding: 10px; }
QLineEdit, QComboBox { padding: 8px; border: 1px solid #cbd4e0; border-radius: 4px; background: #fff; }
QLineEdit:focus, QComboBox:focus { border-color: #0867d5; }
QTableView, QTableWidget { border: 0; background: #fff; selection-background-color: #e4efff; selection-color: #152137; gridline-color: #edf0f5; }
QTableView::item { border-bottom: 1px solid #edf0f5; padding: 4px; }
QHeaderView::section { background: #f8fafd; color: #64748b; font-weight: 500; padding: 10px 7px; border: 0; border-bottom: 1px solid #dde4ee; }
QTreeWidget, QListWidget { border: 0; background: #f5f7fa; outline: none; }
QTreeWidget::item, QListWidget::item { padding: 9px 5px; border-radius: 4px; }
QTreeWidget::item:selected, QListWidget::item:selected { background: #e0edff; color: #075ec2; }
QGroupBox { border: 1px solid #e0e6ee; background: #fff; border-radius: 5px; margin-top: 17px; padding: 14px; font-weight: 600; }
QGroupBox::title { subcontrol-origin: margin; left: 14px; padding: 0 5px; }
QCheckBox, QRadioButton { spacing: 8px; padding: 5px 0; }
QProgressBar { border: 0; background: #e3e9f2; border-radius: 3px; max-height: 7px; }
QProgressBar::chunk { background: #1476de; border-radius: 3px; }
QSplitter::handle { background: #e1e6ee; }
QStatusBar { background: #f7f9fc; border-top: 1px solid #dce3ed; color: #65748a; }
QPlainTextEdit { border: 1px solid #e0e6ee; background: #fff; }
"""


def label(text, heading=False, muted=False, wrap=False):
    w = QLabel(text)
    w.setProperty('heading', heading)
    w.setProperty('muted', muted)
    w.setWordWrap(wrap)
    return w


def button(text, callback=None, primary=False):
    w = QPushButton(text)
    w.setProperty('primary', primary)
    if callback:
        w.clicked.connect(callback)
    return w


def section(title):
    w = QGroupBox(title)
    layout = QVBoxLayout(w)
    layout.setSpacing(9)
    return w, layout


class TaskSignals(QObject):
    done = Signal(object)
    error = Signal(str)


class Task(QRunnable):
    def __init__(self, fn):
        super().__init__()
        self.fn = fn
        self.signals = TaskSignals()

    def run(self):
        try:
            self.signals.done.emit(self.fn())
        except Exception as e:
            self.signals.error.emit(str(e))


class FileModel(QAbstractTableModel):
    headers = ['', 'Name', 'Type', 'Size', 'Status', 'Category']

    def __init__(self, parent=None):
        super().__init__(parent)
        self.records = []
        self.indexes = {}
        self.checked = set()
        self.root = None
        self.icons = {}

    def reset(self, root, records):
        self.beginResetModel()
        self.root = Path(root)
        self.records = list(records)
        self.indexes = {r.source: i for i, r in enumerate(records)}
        self.checked.clear()
        self.icons.clear()
        self.endResetModel()

    def upsert(self, rec):
        if rec.source in self.indexes:
            i = self.indexes[rec.source]
            self.records[i] = rec
            self.dataChanged.emit(self.index(i, 0), self.index(i, 5))
        else:
            i = len(self.records)
            self.beginInsertRows(QModelIndex(), i, i)
            self.indexes[rec.source] = i
            self.records.append(rec)
            self.endInsertRows()

    def rowCount(self, parent=QModelIndex()):
        return 0 if parent.isValid() else len(self.records)

    def columnCount(self, parent=QModelIndex()):
        return 6

    def headerData(self, section, orientation, role=Qt.ItemDataRole.DisplayRole):
        if orientation == Qt.Orientation.Horizontal and role == Qt.ItemDataRole.DisplayRole:
            return self.headers[section]

    def data(self, index, role=Qt.ItemDataRole.DisplayRole):
        if not index.isValid():
            return None
        r, c = self.records[index.row()], index.column()
        if role == Qt.ItemDataRole.DisplayRole:
            return ['', r.name, Path(r.name).suffix.lstrip('.').upper() or r.kind,
                    human_size(r.size), r.status, 'Duplicate' if r.duplicate_of else r.effective_category][c]
        if role == Qt.ItemDataRole.UserRole:
            return r.size if c == 3 else (self.data(index) or '').casefold()
        if role == Qt.ItemDataRole.CheckStateRole and c == 0:
            return Qt.CheckState.Checked if r.source in self.checked else Qt.CheckState.Unchecked
        if role == Qt.ItemDataRole.ToolTipRole:
            return r.reason
        if role == Qt.ItemDataRole.ForegroundRole and c == 4:
            return QColor('#a26116') if r.status in ('Not validated', 'Decode failed', 'Container error', 'Encrypted') else QColor('#2d7253')
        if role == Qt.ItemDataRole.DecorationRole and c == 1 and r.thumbnail:
            if r.thumbnail not in self.icons:
                try:
                    thumb = safe_job_path(self.root, r.thumbnail)
                    self.icons[r.thumbnail] = QIcon(str(thumb))
                except ValueError:
                    return None
                if len(self.icons) > 1500:
                    self.icons.pop(next(iter(self.icons)))
            return self.icons.get(r.thumbnail)

    def flags(self, index):
        flags = super().flags(index)
        return flags | Qt.ItemFlag.ItemIsUserCheckable if index.column() == 0 else flags

    def setData(self, index, value, role=Qt.ItemDataRole.EditRole):
        if role == Qt.ItemDataRole.CheckStateRole and index.column() == 0:
            source = self.records[index.row()].source
            if value == Qt.CheckState.Checked.value or value == Qt.CheckState.Checked:
                self.checked.add(source)
            else:
                self.checked.discard(source)
            self.dataChanged.emit(index, index, [role])
            return True
        return False


class FileFilter(QSortFilterProxyModel):
    category = 'All files'
    query = ''

    def filterAcceptsRow(self, row, parent):
        r = self.sourceModel().records[row]
        if self.query and self.query not in (r.name + ' ' + r.kind + ' ' + r.effective_category + ' ' + r.camera).casefold():
            return False
        c = self.category
        if c == 'All files': return True
        if c == 'Duplicates': return bool(r.duplicate_of)
        if c == 'Similar images': return bool(r.similar_to)
        if c in ('Photos', 'Videos', 'Music', 'Documents', 'Other'): return r.kind == c
        return r.effective_category == c


class Preview(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.root = None
        self.record = None
        self.pixmap = None
        layout = QVBoxLayout(self)
        layout.setContentsMargins(20, 18, 20, 18)
        layout.setSpacing(12)
        layout.addWidget(label('Preview', heading=True))
        self.pages = QStackedWidget()
        self.empty = label('Select a file to preview it.', muted=True, wrap=True)
        self.empty.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.pages.addWidget(self.empty)
        self.image = QLabel()
        self.image.setMinimumSize(220, 180)
        self.image.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.image.setSizePolicy(QSizePolicy.Policy.Ignored, QSizePolicy.Policy.Ignored)
        self.pages.addWidget(self.image)
        self.text = QPlainTextEdit()
        self.text.setReadOnly(True)
        self.pages.addWidget(self.text)
        self.media_widget = QWidget()
        self.media_layout = QVBoxLayout(self.media_widget)
        self.player = None
        try:
            from PySide6.QtMultimedia import QAudioOutput, QMediaPlayer
            from PySide6.QtMultimediaWidgets import QVideoWidget
            self.video = QVideoWidget()
            self.video.setMinimumHeight(160)
            self.media_layout.addWidget(self.video, 1)
            self.player = QMediaPlayer(self)
            self.audio = QAudioOutput(self)
            self.audio.setVolume(.6)
            self.player.setAudioOutput(self.audio)
            self.player.setVideoOutput(self.video)
            self.play_btn = button('Play', self.play_pause)
            self.media_layout.addWidget(self.play_btn)
            self.media_status = label('Ready to play', muted=True, wrap=True)
            self.media_layout.addWidget(self.media_status)
            self.player.errorOccurred.connect(lambda *_: self.media_status.setText('Preview unavailable: ' + self.player.errorString()))
            self.player.durationChanged.connect(lambda n: self.media_status.setText(f'Duration: {n // 60000}:{n // 1000 % 60:02d}'))
        except ImportError:
            self.media_layout.addWidget(label('Media preview is unavailable. Use Open file.', muted=True, wrap=True))
        self.pages.addWidget(self.media_widget)
        layout.addWidget(self.pages, 1)
        self.filename = label('', wrap=True)
        self.filename.setStyleSheet('font-size: 17px; font-weight: 600')
        layout.addWidget(self.filename)
        self.properties = QLabel()
        self.properties.setWordWrap(True)
        self.properties.setTextFormat(Qt.TextFormat.PlainText)
        layout.addWidget(self.properties)
        self.reason = label('', muted=True, wrap=True)
        self.reason.setTextFormat(Qt.TextFormat.PlainText)
        layout.addWidget(self.reason)
        self.open_btn = button('Open file', self.open_file, primary=True)
        self.open_btn.setEnabled(False)
        self.reclass_btn = button('Change category')
        self.reclass_btn.setEnabled(False)
        self.similar_btn = button('Compare similar image', self.compare_similar)
        self.similar_btn.hide()
        layout.addWidget(self.open_btn)
        layout.addWidget(self.reclass_btn)
        layout.addWidget(self.similar_btn)

    def clear(self):
        if self.player:
            self.player.stop()
            self.player.setSource(QUrl())
        self.root = self.record = self.pixmap = None
        self.filename.clear()
        self.properties.clear()
        self.reason.clear()
        self.pages.setCurrentIndex(0)
        self.open_btn.setEnabled(False)
        self.reclass_btn.setEnabled(False)
        self.similar_btn.hide()

    def display(self, root, rec, active=False):
        self.clear()
        self.root, self.record = Path(root), rec
        self.filename.setText(rec.name)
        self.filename.setTextFormat(Qt.TextFormat.PlainText)
        details = [('Category', rec.effective_category), ('File type', rec.kind), ('Size', human_size(rec.size)), ('Check', rec.status)]
        if rec.width:
            details.append(('Dimensions', f'{rec.width:,} × {rec.height:,}'))
        if rec.camera: details.append(('Camera', rec.camera))
        if rec.date_taken: details.append(('Date taken', rec.date_taken))
        self.properties.setText('\n'.join(f'{k}:  {v}' for k, v in details))
        self.reason.setText(rec.reason)
        self.open_btn.setEnabled(True)
        self.reclass_btn.setEnabled(not active)
        self.reclass_btn.setToolTip('Available when recovery/sorting has stopped.' if active else '')
        self.similar_btn.setVisible(bool(rec.similar_to or rec.duplicate_of))
        try:
            path = safe_job_path(root, rec.output)
            if rec.thumbnail:
                self.pixmap = QPixmap(str(safe_job_path(root, rec.thumbnail)))
                self.pages.setCurrentIndex(1)
                self.fit_image()
            elif rec.kind in ('Videos', 'Music'):
                self.pages.setCurrentIndex(3)
                if self.player:
                    self.video.setVisible(rec.kind == 'Videos')
                    self.media_status.setText('Press Play to preview. Playback does not verify the entire file.')
                    self.player.setSource(QUrl.fromLocalFile(str(path)))
            elif rec.kind == 'Documents':
                self.preview_document(path)
            else:
                self.empty.setText('No built-in preview for this file type. The original is preserved.')
        except Exception as e:
            self.pages.setCurrentIndex(0)
            self.empty.setText('Preview unavailable: ' + str(e)[:160])

    def preview_document(self, path):
        ext = path.suffix.lower()
        if ext == '.pdf':
            from PySide6.QtPdf import QPdfDocument
            doc = QPdfDocument(self)
            err = doc.load(str(path))
            if err == QPdfDocument.Error.None_ and doc.pageCount():
                image = doc.render(0, QSize(800, 1040))
                self.pixmap = QPixmap.fromImage(image)
                self.pages.setCurrentIndex(1)
                self.fit_image()
                doc.close()
                doc.deleteLater()
                return
            doc.close()
            doc.deleteLater()
            raise ValueError('PDF could not be rendered (it may require a password).')
        if ext in ('.docx', '.odt'):
            with zipfile.ZipFile(path) as z:
                member = 'word/document.xml' if ext == '.docx' else 'content.xml'
                if z.getinfo(member).file_size > 2 * 1024 * 1024:
                    raise ValueError('Document is too large for a text preview.')
                tree = ET.fromstring(z.read(member))
                content = '\n'.join(''.join(p.itertext()) for p in tree.iter() if p.tag.endswith('}p'))
            self.text.setPlainText(content[:100000])
        elif ext in ('.txt', '.csv', '.tsv', '.md', '.rtf', '.log', '.xml', '.json', '.html', '.htm'):
            with path.open('rb') as f:
                content = f.read(100000).decode('utf-8-sig', errors='replace')
            self.text.setPlainText(content)
        else:
            raise ValueError('Use Open file for this document format.')
        self.pages.setCurrentIndex(2)

    def fit_image(self):
        if self.pixmap and not self.pixmap.isNull():
            self.image.setPixmap(self.pixmap.scaled(max(100, self.image.width() - 4), max(100, self.image.height() - 4),
                                                    Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation))

    def resizeEvent(self, event):
        super().resizeEvent(event)
        self.fit_image()

    def play_pause(self):
        from PySide6.QtMultimedia import QMediaPlayer
        if self.player.playbackState() == QMediaPlayer.PlaybackState.PlayingState:
            self.player.pause()
            self.play_btn.setText('Play')
        else:
            self.player.play()
            self.play_btn.setText('Pause')

    def open_file(self):
        if self.record:
            try:
                path = safe_job_path(self.root, self.record.output)
                QDesktopServices.openUrl(QUrl.fromLocalFile(str(path)))
            except ValueError as e:
                QMessageBox.warning(self, 'Invalid file path', str(e))

    def compare_similar(self):
        rec = self.record
        dialog = QDialog(self)
        dialog.setWindowTitle('Compare images · similarity is a review hint')
        dialog.resize(1000, 600)
        layout = QVBoxLayout(dialog)
        layout.addWidget(label('Exact duplicate' if rec.duplicate_of else 'Possibly similar images', heading=True))
        layout.addWidget(label('Compare the images yourself. Similarity does not establish that they are the same photo.', muted=True, wrap=True))
        row = QHBoxLayout()
        for relative in (rec.output, rec.duplicate_of or rec.similar_to):
            try:
                path = safe_job_path(self.root, relative)
                from PIL import Image, ImageOps
                from PIL.ImageQt import ImageQt
                with Image.open(path) as image:
                    image = ImageOps.exif_transpose(image)
                    image.thumbnail((450, 380))
                    pix = QPixmap.fromImage(ImageQt(image.convert('RGBA')))
                panel = QWidget()
                col = QVBoxLayout(panel)
                view = QLabel()
                view.setAlignment(Qt.AlignmentFlag.AlignCenter)
                view.setPixmap(pix)
                col.addWidget(view, 1)
                col.addWidget(label(path.name, wrap=True))
                col.addWidget(label(human_size(path.stat().st_size), muted=True))
                row.addWidget(panel)
            except Exception:
                row.addWidget(label('Preview unavailable', muted=True))
        layout.addLayout(row, 1)
        layout.addWidget(button('Close', dialog.accept))
        dialog.exec()


class MainWindow(QMainWindow):
    def __init__(self, state_dir=None):
        super().__init__()
        self.setWindowTitle(f'{APP_NAME} · {__version__}')
        self.resize(1440, 920)
        self.setMinimumSize(1080, 720)
        self.events = queue.Queue()
        self.session = None
        self.thread = None
        self.exporting = False
        self.root = None
        self.config = None
        self.drives = []
        self.explicit_source = None
        default_state = (Path.home() / 'Library/Application Support/Pupster Recovery' if sys.platform == 'darwin'
                         else Path(os.environ.get('LOCALAPPDATA', Path.home() / '.local' / 'share')) / 'RecoveryPreview')
        self.state_dir = Path(state_dir or default_state)
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.model = FileModel(self)
        self.proxy = FileFilter(self)
        self.proxy.setSourceModel(self.model)
        self.proxy.setSortRole(Qt.ItemDataRole.UserRole)
        self.tasks = []
        self.pool = QThreadPool(self)
        self._toolbar()
        self.stack = QStackedWidget()
        self.setCentralWidget(self.stack)
        self.setup_page = self._setup_page()
        self.results_page = self._results_page()
        self.stack.addWidget(self.setup_page)
        self.stack.addWidget(self.results_page)
        self.statusBar().showMessage('Ready · Local processing · Originals preserved')
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.drain_events)
        self.timer.start(120)
        self.update_recent()
        QTimer.singleShot(100, self.refresh_drives)

    @property
    def active(self):
        return self.thread is not None and self.thread.is_alive()

    def background(self, fn, done, error=None):
        task = Task(fn)
        self.tasks.append(task)
        def cleanup(*_):
            if task in self.tasks: self.tasks.remove(task)
        task.signals.done.connect(done)
        task.signals.done.connect(cleanup)
        task.signals.error.connect(error or (lambda msg: QMessageBox.warning(self, 'Recovery', msg)))
        task.signals.error.connect(cleanup)
        self.pool.start(task)

    def _toolbar(self):
        bar = QToolBar()
        bar.setMovable(False)
        self.addToolBar(bar)
        self.new_action = QAction('New recovery', self)
        self.new_action.triggered.connect(self.show_setup)
        bar.addAction(self.new_action)
        self.open_action = QAction('Open results', self)
        self.open_action.triggered.connect(self.open_results)
        bar.addAction(self.open_action)
        self.export_action = QAction('Export selected', self)
        self.export_action.triggered.connect(self.export_selected)
        self.export_action.setEnabled(False)
        bar.addAction(self.export_action)
        bar.addSeparator()
        self.report_action = QAction('Save report', self)
        self.report_action.triggered.connect(self.save_report)
        self.report_action.setEnabled(False)
        bar.addAction(self.report_action)
        spacer = QWidget()
        spacer.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Preferred)
        bar.addWidget(spacer)
        self.search = QLineEdit()
        self.search.setPlaceholderText('Search recovered files…')
        self.search.setMaximumWidth(350)
        self.search.setMinimumWidth(220)
        self.search.textChanged.connect(self.search_changed)
        bar.addWidget(self.search)
        about = QAction('About', self)
        about.triggered.connect(self.about)
        bar.addAction(about)

    def _setup_page(self):
        page = QWidget()
        outer = QHBoxLayout(page)
        outer.setContentsMargins(0, 0, 0, 0)
        recent_panel = QWidget()
        recent_panel.setFixedWidth(220)
        recent_layout = QVBoxLayout(recent_panel)
        recent_layout.setContentsMargins(14, 22, 12, 16)
        recent_layout.addWidget(label('Recovery jobs'))
        self.recent = QListWidget()
        self.recent.itemDoubleClicked.connect(self.open_recent)
        recent_layout.addWidget(self.recent, 1)
        recent_layout.addWidget(label('Double-click a saved job\nto open its results.', muted=True, wrap=True))
        outer.addWidget(recent_panel)
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        content = QWidget()
        content.setStyleSheet('QWidget#setupContent { background: #ffffff; }')
        content.setObjectName('setupContent')
        layout = QVBoxLayout(content)
        layout.setContentsMargins(26, 22, 26, 22)
        layout.setSpacing(16)
        layout.addWidget(label('New recovery', heading=True))
        layout.addWidget(label('Choose a source drive and where to save recovered files.', muted=True))
        columns = QHBoxLayout()
        main_col = QVBoxLayout()
        source_box, sl = section('1   Source drive or existing files')
        source_actions = QHBoxLayout()
        self.refresh_btn = button('Refresh drives', self.refresh_drives)
        source_actions.addWidget(self.refresh_btn)
        source_actions.addWidget(button('Open disk image…', self.choose_image))
        source_actions.addWidget(button('Organise a folder…', self.choose_folder))
        sl.addLayout(source_actions)
        self.drive_table = QTableWidget(0, 4)
        self.drive_table.setHorizontalHeaderLabels(['Drive', 'Capacity', 'Format / access', ''])
        self.drive_table.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
        self.drive_table.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
        self.drive_table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.drive_table.verticalHeader().hide()
        self.drive_table.horizontalHeader().setSectionResizeMode(0, QHeaderView.ResizeMode.Stretch)
        self.drive_table.horizontalHeader().setSectionResizeMode(2, QHeaderView.ResizeMode.Stretch)
        self.drive_table.setColumnWidth(1, 90)
        self.drive_table.setColumnWidth(3, 60)
        self.drive_table.setMinimumHeight(205)
        self.drive_table.setMaximumHeight(260)
        self.drive_table.itemSelectionChanged.connect(self.drive_selected)
        sl.addWidget(self.drive_table)
        self.source_description = label('Select a connected drive, raw disk image or an existing recovery folder.', muted=True, wrap=True)
        self.source_description.setTextFormat(Qt.TextFormat.PlainText)
        sl.addWidget(self.source_description)
        main_col.addWidget(source_box)
        dest_box, dl = section('2   Save recovered files to')
        row = QHBoxLayout()
        self.destination = QLineEdit()
        self.destination.setPlaceholderText('Choose a folder on a different physical drive')
        self.destination.textChanged.connect(self.update_free_space)
        row.addWidget(self.destination, 1)
        row.addWidget(button('Browse…', self.choose_destination))
        dl.addLayout(row)
        self.free_space = label('A new job folder will be created here.', muted=True, wrap=True)
        dl.addWidget(self.free_space)
        notice = label('Source and destination must be on different physical drives.', wrap=True)
        notice.setProperty('notice', True)
        dl.addWidget(notice)
        main_col.addWidget(dest_box)
        types_box, tl = section('3   File types')
        type_grid = QGridLayout()
        self.type_checks = {}
        for i, (key, title) in enumerate([('Photos', 'Photos'), ('Videos', 'Videos'), ('Music', 'Music & audio'),
                                           ('Documents', 'Documents'), ('Other', 'Other personal files')]):
            check = QCheckBox(title)
            check.setChecked(True)
            self.type_checks[key] = check
            type_grid.addWidget(check, i // 3, i % 3)
        tl.addLayout(type_grid)
        tl.addWidget(label('Applications and system files are excluded from organised results.', muted=True, wrap=True))
        main_col.addWidget(types_box)
        main_col.addStretch(1)
        columns.addLayout(main_col, 7)
        settings = QWidget()
        settings.setMinimumWidth(275)
        settings.setMaximumWidth(350)
        right = QVBoxLayout(settings)
        right.setContentsMargins(18, 16, 0, 0)
        right.setSpacing(12)
        right.addWidget(label('Recovery settings', heading=True))
        self.mode_label = label('Deep recovery', wrap=True)
        self.mode_label.setStyleSheet('font-weight: 600; font-size: 15px')
        right.addWidget(self.mode_label)
        self.mode_description = label('PhotoRec scans the underlying data for recoverable personal files. Original names and folders are usually unavailable.', muted=True, wrap=True)
        right.addWidget(self.mode_description)
        right.addWidget(label('Automatic organisation', heading=False))
        self.photo_sort = QCheckBox('Separate photos and thumbnails')
        self.photo_sort.setChecked(True)
        right.addWidget(self.photo_sort)
        self.duplicate_check = QCheckBox('Identify exact duplicates')
        self.duplicate_check.setChecked(True)
        right.addWidget(self.duplicate_check)
        right.addWidget(label('Files are grouped by type. Image damage is checked automatically.', muted=True, wrap=True))
        right.addWidget(label('Personal-photo detection uses camera metadata and image checks in this first version. Uncertain images stay in Needs review.', muted=True, wrap=True))
        right.addStretch(1)
        if sys.platform == 'darwin':
            right.addWidget(button('Disk access settings…', lambda: QDesktopServices.openUrl(QUrl('x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'))))
        info = label('Encrypted raw data cannot be recovered without decryption. APFS/FileVault unlocking and original APFS folders are not supported yet.', wrap=True)
        info.setProperty('notice', True)
        right.addWidget(info)
        columns.addWidget(settings, 3)
        layout.addLayout(columns, 1)
        bottom = QHBoxLayout()
        platform_text = 'macOS 12 or newer' if sys.platform == 'darwin' else ('Windows 10/11, 64-bit' if os.name == 'nt' else 'Linux, 64-bit')
        bottom.addWidget(label(f'Version {__version__} · {platform_text}', muted=True))
        bottom.addStretch(1)
        self.start_btn = button('Start recovery', self.start_recovery, primary=True)
        bottom.addWidget(self.start_btn)
        layout.addLayout(bottom)
        scroll.setWidget(content)
        outer.addWidget(scroll, 1)
        return page

    def _results_page(self):
        page = QWidget()
        layout = QVBoxLayout(page)
        layout.setContentsMargins(0, 0, 0, 0)
        layout.setSpacing(0)
        strip = QWidget()
        strip.setStyleSheet('background: #ffffff')
        strip_layout = QHBoxLayout(strip)
        strip_layout.setContentsMargins(18, 12, 18, 12)
        self.job_label = label('Recovered files')
        self.job_label.setTextFormat(Qt.TextFormat.PlainText)
        strip_layout.addWidget(self.job_label, 2)
        self.progress_label = label('Ready', muted=True)
        strip_layout.addWidget(self.progress_label, 2)
        self.progress_bar = QProgressBar()
        self.progress_bar.setTextVisible(False)
        self.progress_bar.setRange(0, 1)
        strip_layout.addWidget(self.progress_bar, 3)
        self.pause_btn = button('Pause', self.toggle_pause)
        self.stop_btn = button('Stop', self.stop_recovery)
        strip_layout.addWidget(self.pause_btn)
        strip_layout.addWidget(self.stop_btn)
        self.folder_btn = button('Open job folder', self.open_job_folder)
        strip_layout.addWidget(self.folder_btn)
        layout.addWidget(strip)
        splitter = QSplitter()
        self.tree = QTreeWidget()
        self.tree.setHeaderHidden(True)
        self.tree.setMinimumWidth(185)
        self.tree.setMaximumWidth(350)
        self.tree.setColumnCount(2)
        self.tree.setColumnWidth(0, 180)
        self.tree.setColumnWidth(1, 62)
        self.category_items = {}
        all_item = self.add_category('All files')
        photos = self.add_category('Photos')
        for title in ('Personal photos', 'Thumbnails', 'Screenshots & graphics'):
            self.add_category(title, photos)
        photos.setExpanded(True)
        for title in ('Videos', 'Music', 'Documents', 'Other', 'Needs review', 'Duplicates', 'Similar images', 'Damaged'):
            self.add_category(title)
        self.tree.setCurrentItem(all_item)
        self.tree.currentItemChanged.connect(self.category_changed)
        splitter.addWidget(self.tree)
        list_panel = QWidget()
        lv = QVBoxLayout(list_panel)
        lv.setContentsMargins(0, 0, 0, 0)
        title_row = QHBoxLayout()
        title_row.setContentsMargins(16, 14, 16, 12)
        self.list_title = label('All files', heading=True)
        title_row.addWidget(self.list_title, 1)
        self.select_all = QCheckBox('Select visible')
        self.select_all.toggled.connect(self.check_visible)
        title_row.addWidget(self.select_all)
        lv.addLayout(title_row)
        self.table = QTableView()
        self.table.setModel(self.proxy)
        self.table.setSortingEnabled(True)
        self.table.sortByColumn(1, Qt.SortOrder.AscendingOrder)
        self.table.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
        self.table.setSelectionMode(QAbstractItemView.SelectionMode.ExtendedSelection)
        self.table.setShowGrid(False)
        self.table.setIconSize(QSize(48, 36))
        self.table.verticalHeader().hide()
        self.table.verticalHeader().setDefaultSectionSize(45)
        header = self.table.horizontalHeader()
        header.setSectionResizeMode(1, QHeaderView.ResizeMode.Stretch)
        for c, width in [(0, 35), (2, 65), (3, 85), (4, 130), (5, 140)]:
            self.table.setColumnWidth(c, width)
        self.table.selectionModel().currentRowChanged.connect(self.file_selected)
        self.table.doubleClicked.connect(lambda _: self.preview.open_file())
        lv.addWidget(self.table, 1)
        self.result_count = label('0 files', muted=True)
        self.result_count.setContentsMargins(16, 8, 16, 8)
        lv.addWidget(self.result_count)
        splitter.addWidget(list_panel)
        self.preview = Preview()
        self.preview.setMinimumWidth(285)
        self.preview.reclass_btn.clicked.connect(self.reclassify)
        splitter.addWidget(self.preview)
        splitter.setSizes([230, 740, 420])
        layout.addWidget(splitter, 1)
        return page

    def add_category(self, title, parent=None):
        item = QTreeWidgetItem([title, ''])
        item.setData(0, Qt.ItemDataRole.UserRole, title)
        item.setTextAlignment(1, Qt.AlignmentFlag.AlignRight)
        parent.addChild(item) if parent else self.tree.addTopLevelItem(item)
        self.category_items[title] = item
        return item

    def refresh_drives(self):
        self.refresh_btn.setEnabled(False)
        self.source_description.setText('Checking connected physical drives…')
        self.background(discover_drives, self.drives_loaded, self.drives_failed)

    def drives_loaded(self, drives):
        self.refresh_btn.setEnabled(True)
        self.drives = drives
        self.drive_table.setRowCount(len(drives))
        for i, d in enumerate(drives):
            for c, value in enumerate([f'{d.label} · Disk {d.number}', human_size(d.size),
                                        d.formats + (' · ' + ', '.join(d.mounts) if d.mounts else ' · No drive letter'),
                                        'System' if d.system else '']):
                item = QTableWidgetItem(value)
                item.setToolTip(d.path)
                self.drive_table.setItem(i, c, item)
            self.drive_table.setRowHeight(i, 44)
        if not self.explicit_source:
            self.source_description.setText('Select a drive above, or open a raw disk image or recovery folder.' if drives else
                ('No physical drives listed. Check Disk access settings. You can still open a disk image or folder.' if sys.platform == 'darwin' else
                 'No physical drives listed. On Windows, try Run as administrator. You can still open a disk image or folder.'))

    def drives_failed(self, msg):
        self.refresh_btn.setEnabled(True)
        self.source_description.setText(msg)

    def drive_selected(self):
        row = self.drive_table.currentRow()
        if 0 <= row < len(self.drives):
            self.explicit_source = None
            d = self.drives[row]
            self.source_description.setText(f'{d.path} · {d.label}' + (' · Running system drive: connect it to another PC to recover.' if d.system else ''))
            self.mode_label.setText('Deep recovery')
            self.start_btn.setText('Start recovery')
            self.mode_description.setText('Scan the full physical drive for recoverable files, including drives without a letter. Original names and folders are usually unavailable.')

    def choose_image(self):
        path, _ = QFileDialog.getOpenFileName(self, 'Open raw disk image', '', 'Raw disk images (*.dd *.img *.raw);;All files (*)')
        if path:
            self.drive_table.clearSelection()
            self.explicit_source = ('deep', path)
            self.source_description.setText('Disk image: ' + path)
            self.mode_label.setText('Deep recovery from image')
            self.start_btn.setText('Start recovery')
            self.mode_description.setText('Scan this raw disk image without modifying it. Compressed images and E01 containers are not supported in this version.')

    def choose_folder(self):
        path = QFileDialog.getExistingDirectory(self, 'Choose existing recovery folder')
        if path:
            self.drive_table.clearSelection()
            self.explicit_source = ('folder', path)
            self.source_description.setText('Existing folder: ' + path)
            self.mode_label.setText('Organise existing files')
            self.mode_description.setText('Copy and organise accessible personal files. This mode does not search for deleted files. Original filenames are retained.')
            self.start_btn.setText('Start organising')

    def choose_destination(self):
        path = QFileDialog.getExistingDirectory(self, 'Save recovered files to a different physical drive')
        if path: self.destination.setText(path)

    def update_free_space(self):
        try:
            path = Path(self.destination.text())
            while not path.exists() and path.parent != path:
                path = path.parent
            if self.destination.text() and path.exists():
                self.free_space.setText(f'{human_size(shutil.disk_usage(path).free)} free · A new job folder will be created.')
            else:
                self.free_space.setText('A new job folder will be created here.')
        except OSError:
            self.free_space.setText('Free space could not be read.')

    def show_setup(self):
        if self.active or self.exporting:
            QMessageBox.information(self, 'Recovery in progress', 'Stop or finish the current operation before starting another job.')
            return
        self.stack.setCurrentWidget(self.setup_page)
        self.search.setEnabled(False)

    def start_recovery(self):
        if self.active or self.exporting: return
        if not self.destination.text().strip():
            QMessageBox.information(self, 'Choose a destination', 'Choose where to save the recovered files.')
            return
        if self.explicit_source:
            mode, source = self.explicit_source
            number, name = -1, Path(source).name
        else:
            row = self.drive_table.currentRow()
            if row < 0 or row >= len(self.drives) or not self.drive_table.selectionModel().hasSelection():
                QMessageBox.information(self, 'Choose a source', 'Select a drive, disk image or existing recovery folder.')
                return
            d = self.drives[row]
            if d.system:
                QMessageBox.information(self, 'System drive', 'Connect this drive to another computer. This version does not recover from its running system drive.')
                return
            if 'Encrypted' in d.formats:
                QMessageBox.information(self, 'Encrypted drive', 'Deep scanning encrypted data is not supported. Unlock it using its original operating system, then use Organise a folder to copy accessible files.')
                return
            mode, source, number, name = 'deep', d.path, d.number, d.label
        config = JobConfig(source=source, destination=self.destination.text().strip(), mode=mode,
            categories=[k for k, c in self.type_checks.items() if c.isChecked()],
            organise_photos=self.photo_sort.isChecked(), duplicates=self.duplicate_check.isChecked(),
            source_number=number, source_label=name)
        self.config = config
        self.root = None
        self.report_action.setEnabled(False)
        self.preview.clear()
        self.model.reset(Path(config.destination), [])
        self.proxy.category = 'All files'
        self.proxy.query = ''
        self.search.clear()
        self.tree.setCurrentItem(self.category_items['All files'])
        self.proxy.invalidateFilter()
        self.stack.setCurrentWidget(self.results_page)
        self.job_label.setText(name)
        self.search.setEnabled(True)
        self.session = RecoverySession(config, lambda k, v: self.events.put((k, v)))
        self.thread = threading.Thread(target=self.session.run, daemon=False)
        self.progress_bar.setRange(0, 0)
        self.progress_label.setText('Preparing recovery…')
        self.pause_btn.setText('Pause')
        self.pause_btn.setEnabled(True)
        self.stop_btn.setEnabled(True)
        self.export_action.setEnabled(False)
        self.thread.start()

    def toggle_pause(self):
        if self.active:
            paused = not self.session.pause_event.is_set()
            self.session.pause(paused)
            self.pause_btn.setText('Resume' if paused else 'Pause')
            self.progress_label.setText('Pausing…' if paused else 'Resuming…')

    def stop_recovery(self):
        if self.active:
            self.session.stop()
            self.stop_btn.setEnabled(False)
            self.pause_btn.setEnabled(False)
            self.progress_label.setText('Stopping · keeping recovered files…')

    def drain_events(self):
        changed = False
        for _ in range(300):
            try: kind, value = self.events.get_nowait()
            except queue.Empty: break
            if kind == 'started':
                self.root = Path(value)
                self.model.root = self.root
                self.remember(self.root)
                self.report_action.setEnabled(True)
            elif kind == 'file':
                self.model.upsert(FileRecord(**value))
                changed = True
            elif kind == 'progress':
                text = 'Paused' if self.session and self.session.pause_event.is_set() else value['text']
                self.progress_label.setText(text)
                self.statusBar().showMessage(f"{value['count']:,} files organised · {human_size(value['bytes'])} saved · {value['skipped']:,} outside selected types")
            elif kind == 'finished':
                self.progress_bar.setRange(0, 1)
                self.progress_bar.setValue(1)
                self.progress_label.setText(value['status'] + (f" · {value['errors']} errors — see report" if value['errors'] else ''))
                self.pause_btn.setEnabled(False)
                self.stop_btn.setEnabled(False)
                self.export_action.setEnabled(True)
                self.report_action.setEnabled(True)
                QTimer.singleShot(200, self.refresh_preview)
                changed = True
            elif kind == 'error':
                self.progress_bar.setRange(0, 1)
                self.progress_bar.setValue(0)
                self.progress_label.setText('Operation failed · partial results kept')
                self.pause_btn.setEnabled(False)
                self.stop_btn.setEnabled(False)
                self.export_action.setEnabled(bool(self.root))
                QMessageBox.warning(self, 'Recovery needs attention', value)
                QTimer.singleShot(200, self.refresh_preview)
            elif kind == 'export_done':
                self.exporting = False
                self.export_action.setEnabled(True)
                self.statusBar().showMessage(value)
            elif kind == 'export_error':
                self.exporting = False
                self.export_action.setEnabled(True)
                QMessageBox.warning(self, 'Export needs attention', value)
        if changed:
            self.update_counts()

    def update_counts(self):
        counts = {k: 0 for k in self.category_items}
        for r in self.model.records:
            counts['All files'] += 1
            counts[r.kind] = counts.get(r.kind, 0) + 1
            if r.effective_category != r.kind and r.effective_category != 'Duplicates':
                counts[r.effective_category] = counts.get(r.effective_category, 0) + 1
            if r.duplicate_of: counts['Duplicates'] += 1
            if r.similar_to: counts['Similar images'] += 1
        for k, item in self.category_items.items():
            item.setText(1, f'{counts[k]:,}')
        total_size = sum(r.size for r in self.model.records)
        self.result_count.setText(f'{self.proxy.rowCount():,} shown · {len(self.model.records):,} total · {human_size(total_size)}')

    def category_changed(self, current, previous):
        if current:
            self.proxy.category = current.data(0, Qt.ItemDataRole.UserRole)
            self.list_title.setText(self.proxy.category)
            self.proxy.invalidateFilter()
            self.select_all.blockSignals(True)
            self.select_all.setChecked(False)
            self.select_all.blockSignals(False)
            self.update_counts()

    def search_changed(self, text):
        self.proxy.query = text.casefold().strip()
        self.proxy.invalidateFilter()
        if hasattr(self, 'result_count'): self.update_counts()

    def check_visible(self, checked):
        for row in range(self.proxy.rowCount()):
            index = self.proxy.index(row, 0)
            self.proxy.setData(index, Qt.CheckState.Checked if checked else Qt.CheckState.Unchecked, Qt.ItemDataRole.CheckStateRole)

    def file_selected(self, current, previous):
        if current.isValid() and self.root:
            source_index = self.proxy.mapToSource(current)
            self.preview.display(self.root, self.model.records[source_index.row()], self.active)

    def refresh_preview(self):
        self.file_selected(self.table.currentIndex(), QModelIndex())

    def open_job_folder(self):
        if self.root and self.root.exists():
            QDesktopServices.openUrl(QUrl.fromLocalFile(str(self.root)))

    def open_results(self):
        if self.active or self.exporting:
            QMessageBox.information(self, 'Operation in progress', 'Finish the current operation before opening another job.')
            return
        path = QFileDialog.getExistingDirectory(self, 'Open a Recovery job folder (contains job.json)')
        if path: self.load_job(path)

    def load_job(self, path):
        if self.active or self.exporting: return
        try:
            root = Path(path)
            config = JobConfig.load(root)
            store = Store(root)
            try:
                records = store.records()
                status = store.get_state('status', 'Saved results')
            finally:
                store.close()
            self.config, self.root = config, root
            self.preview.clear()
            self.model.reset(root, records)
            self.proxy.invalidateFilter()
            self.search.setEnabled(True)
            self.stack.setCurrentWidget(self.results_page)
            self.job_label.setText(config.source_label or Path(config.source).name)
            self.progress_label.setText(status if status not in ('Running', 'Sorting') else 'Interrupted · partial results preserved')
            self.progress_bar.setRange(0, 1)
            self.progress_bar.setValue(1 if status == 'Completed' else 0)
            self.pause_btn.setEnabled(False)
            self.stop_btn.setEnabled(False)
            self.export_action.setEnabled(True)
            self.report_action.setEnabled(True)
            self.remember(root)
            self.update_counts()
        except Exception as e:
            QMessageBox.warning(self, 'Could not open results', str(e))

    def remember(self, root):
        path = self.state_dir / 'recent.json'
        try:
            recent = json.loads(path.read_text()) if path.exists() else []
            recent = [str(root)] + [r for r in recent if r != str(root)]
            path.write_text(json.dumps(recent[:20]), encoding='utf-8')
            self.update_recent()
        except OSError:
            pass

    def update_recent(self):
        self.recent.clear()
        path = self.state_dir / 'recent.json'
        try:
            for root in json.loads(path.read_text()) if path.exists() else []:
                item = QListWidgetItem(Path(root).name)
                item.setData(Qt.ItemDataRole.UserRole, root)
                item.setToolTip(root)
                self.recent.addItem(item)
        except (OSError, ValueError):
            pass

    def open_recent(self, item):
        self.load_job(item.data(Qt.ItemDataRole.UserRole))

    def export_selected(self):
        if self.active or self.exporting or not self.root: return
        sources = self.model.checked or {self.model.records[self.proxy.mapToSource(i).row()].source for i in self.table.selectionModel().selectedRows()}
        records = [replace(r) for r in self.model.records if r.source in sources]
        if not records:
            QMessageBox.information(self, 'Select files', 'Tick files in the list, or select one or more rows to export.')
            return
        destination = QFileDialog.getExistingDirectory(self, 'Export selected files')
        if not destination: return
        try:
            config = replace(self.config, destination=destination)
            validate_destination(config, Path(__file__).parent.parent)
            if Path(destination).resolve().is_relative_to(self.root.resolve()):
                raise ValueError('Choose an export folder outside this recovery job.')
        except Exception as e:
            QMessageBox.warning(self, 'Choose another export location', str(e))
            return
        root = self.root
        output = Path(destination) / ('Export-' + self.config.job_id)
        self.exporting = True
        self.export_action.setEnabled(False)
        self.statusBar().showMessage(f'Exporting {len(records):,} files…')
        def export():
            try:
                output.mkdir(parents=True, exist_ok=False)
                for rec in records:
                    src = safe_job_path(root, rec.output)
                    relative = src.relative_to(root / 'Files')
                    dst = output / relative
                    if dst.exists():
                        raise FileExistsError(f'Export already contains {dst.name}. Choose another export location.')
                    copy_atomic(src, dst)
                (output / 'export-summary.json').write_text(json.dumps([asdict(r) for r in records], indent=2), encoding='utf-8')
                self.events.put(('export_done', f'{len(records):,} files exported to {output}'))
            except Exception as e:
                self.events.put(('export_error', str(e)))
        threading.Thread(target=export, daemon=False).start()

    def reclassify(self):
        rec = self.preview.record
        if self.active or self.exporting or not rec: return
        dialog = QDialog(self)
        dialog.setWindowTitle('Change category')
        form = QVBoxLayout(dialog)
        form.addWidget(label('Choose the folder for this recovered copy. The source file stays untouched.', wrap=True))
        combo = QComboBox()
        combo.addItems(CATEGORIES)
        combo.setCurrentText(rec.effective_category)
        form.addWidget(combo)
        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(dialog.accept)
        buttons.rejected.connect(dialog.reject)
        form.addWidget(buttons)
        if dialog.exec() != QDialog.DialogCode.Accepted: return
        updated = replace(rec, manual_category=combo.currentText())
        try:
            old = safe_job_path(self.root, rec.output)
            target = self.root / 'Files' / output_folder(updated) / old.name
            if old != target:
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists(): raise FileExistsError('A file already exists in that category.')
                old.rename(target)
            updated.output = str(target.relative_to(self.root))
            store = Store(self.root)
            try:
                store.put(updated)
                # Update links when the preferred original moves between categories.
                for other in store.records():
                    changed = False
                    if other.duplicate_of == rec.output:
                        other.duplicate_of = updated.output
                        changed = True
                    if other.similar_to == rec.output:
                        other.similar_to = updated.output
                        changed = True
                    if changed:
                        store.put(other)
                        self.model.upsert(other)
                store.report()
            finally:
                store.close()
            self.model.upsert(updated)
            self.update_counts()
            self.preview.display(self.root, updated)
        except Exception as e:
            QMessageBox.warning(self, 'Category could not be changed', str(e))

    def save_report(self):
        if not self.root: return
        path, _ = QFileDialog.getSaveFileName(self, 'Save recovery report', str(self.root / 'recovery-report.csv'), 'CSV report (*.csv)')
        if path:
            try:
                if Path(path).suffix.lower() != '.csv':
                    path += '.csv'
                # Never let a report overwrite any file on the recovery source.
                validate_destination(replace(self.config, destination=str(Path(path).parent)), Path(__file__).parent.parent)
                store = Store(self.root)
                try: store.report(path)
                finally: store.close()
                self.statusBar().showMessage('Report saved: ' + path)
            except Exception as e:
                QMessageBox.warning(self, 'Could not save report', str(e))

    def about(self):
        QMessageBox.information(self, 'About Recovery',
            f'{APP_NAME} {__version__}\n\n'
            'Local desktop recovery and file organisation.\n'
            'PhotoRec 7.2 by Christophe GRENIER / CGSecurity runs unmodified as the deep recovery engine.\n'
            'Qt / PySide6 provides the desktop interface.\n\n'
            'This version uses conservative metadata-based photo classification, not a trained visual AI model.\n'
            'Deep scans do not preserve original names/folders or unlock encrypted drives. '
            'Pause/Resume applies to the current running session; restarting a stopped deep scan is not yet supported.\n\n'
            'See README.md and THIRD-PARTY-NOTICES.md for capabilities, source and licences.')

    def closeEvent(self, event):
        if self.active or self.exporting:
            if self.exporting:
                QMessageBox.information(self, 'Export in progress', 'Please wait for the export to finish before closing.')
                event.ignore()
                return
            self.session.stop()
            self.progress_label.setText('Stopping safely before closing…')
            self.close_timer = QTimer(self)
            self.close_timer.timeout.connect(lambda: self.close() if not self.active else None)
            self.close_timer.start(200)
            event.ignore()
            return
        if self.preview.player:
            self.preview.player.stop()
        super().closeEvent(event)


def run_app():
    app = QApplication.instance() or QApplication([])
    app.setApplicationName(APP_NAME)
    app.setApplicationDisplayName(APP_NAME)
    app.setOrganizationName('Pupster')
    app.setStyle('Fusion')
    app.setStyleSheet(STYLE)
    app.setFont(QFont('Helvetica Neue' if sys.platform == 'darwin' else 'Segoe UI', 10))
    window = MainWindow()
    source_root = Path(__file__).resolve().parents[1]
    icon_path = next((p for p in (source_root / 'assets/pupster-mark.png', source_root.parent / 'assets/pupster-mark.png') if p.is_file()), None)
    icon = QIcon(str(icon_path)) if icon_path else app.style().standardIcon(QStyle.StandardPixmap.SP_DriveHDIcon)
    app.setWindowIcon(icon)
    window.setWindowIcon(icon)
    window.show()
    return app.exec()
