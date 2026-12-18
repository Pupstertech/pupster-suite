"""Raster document, bounded undo history, image operations and atomic saving."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from PySide6.QtCore import QObject, QSaveFile, QIODevice, QRect, Qt, Signal
from PySide6.QtGui import QColor, QImage, QImageReader, QImageWriter, QPainter, QTransform

MAX_PIXELS = 40_000_000
MAX_SIDE = 16_384
HISTORY_BYTES = 128 * 1024 * 1024


def validate_size(width: int, height: int) -> None:
    if not (1 <= width <= MAX_SIDE and 1 <= height <= MAX_SIDE):
        raise ValueError(f"Width and height must be between 1 and {MAX_SIDE:,} pixels.")
    if width * height > MAX_PIXELS:
        raise ValueError("Please use an image smaller than 40 million pixels.")


def blank_image(width=960, height=640, colour=QColor("white")) -> QImage:
    validate_size(width, height)
    image = QImage(width, height, QImage.Format.Format_ARGB32)
    if image.isNull():
        raise MemoryError("There is not enough memory for this canvas.")
    image.fill(colour)
    return image


def read_image(path: str | Path) -> QImage:
    reader = QImageReader(str(path))
    reader.setAutoTransform(True)  # Respect the orientation of phone photos.
    size = reader.size()
    if size.isValid():
        validate_size(size.width(), size.height())
    image = reader.read()
    if image.isNull():
        raise ValueError(reader.errorString() or "This picture could not be opened.")
    validate_size(image.width(), image.height())
    return image.convertToFormat(QImage.Format.Format_ARGB32)


def flatten(image: QImage, colour=QColor("white")) -> QImage:
    result = blank_image(image.width(), image.height(), colour)
    painter = QPainter(result)
    painter.drawImage(0, 0, image)
    painter.end()
    return result.convertToFormat(QImage.Format.Format_RGB32)


def write_image(image: QImage, path: str | Path) -> None:
    """Encode into a temporary file and replace only after a successful save."""
    suffix = Path(path).suffix.lower()
    formats = {".png": b"png", ".jpg": b"jpeg", ".jpeg": b"jpeg",
               ".bmp": b"bmp", ".webp": b"webp"}
    if suffix not in formats:
        raise ValueError("Choose PNG, JPEG, BMP or WebP for the file name.")
    target = QSaveFile(str(path))
    if not target.open(QIODevice.OpenModeFlag.WriteOnly):
        raise OSError(target.errorString())
    writer = QImageWriter(target, formats[suffix])
    writer.setQuality(95)
    output = flatten(image) if suffix in (".jpg", ".jpeg", ".bmp") else image
    if not writer.write(output):
        target.cancelWriting()
        raise OSError(writer.errorString())
    if not target.commit():
        raise OSError(target.errorString())


def flood_fill(image: QImage, x: int, y: int, colour: QColor) -> QImage | None:
    """Exact-colour, four-connected scanline fill. Does not change the source."""
    if not image.rect().contains(x, y):
        return None
    result = image.convertToFormat(QImage.Format.Format_ARGB32).copy()
    pixels = memoryview(result.bits()).cast("I")
    stride = result.bytesPerLine() // 4
    width, height = result.width(), result.height()
    old, new = pixels[y * stride + x], colour.rgba()
    if old == new:
        return None
    pending = [(x, y)]
    while pending:
        sx, sy = pending.pop()
        row = sy * stride
        if pixels[row + sx] != old:
            continue
        left = sx
        while left > 0 and pixels[row + left - 1] == old:
            left -= 1
        above = below = False
        while left < width and pixels[row + left] == old:
            pixels[row + left] = new
            if sy > 0:
                match = pixels[row - stride + left] == old
                if match and not above:
                    pending.append((left, sy - 1))
                above = match
            if sy < height - 1:
                match = pixels[row + stride + left] == old
                if match and not below:
                    pending.append((left, sy + 1))
                below = match
            left += 1
    return result


@dataclass
class Snapshot:
    image: QImage
    revision: int


class Document(QObject):
    changed = Signal()

    def __init__(self, parent=None):
        super().__init__(parent)
        self.path: Path | None = None
        self._next_revision = 0
        self.saved_revision = 0
        self.states: list[Snapshot] = []
        self.index = 0
        self.image = blank_image()
        self.reset(self.image)

    @property
    def dirty(self):
        return self.states[self.index].revision != self.saved_revision

    @property
    def can_undo(self):
        return self.index > 0

    @property
    def can_redo(self):
        return self.index + 1 < len(self.states)

    def reset(self, image: QImage, path: Path | None = None):
        validate_size(image.width(), image.height())
        self._next_revision += 1
        self.image = image.convertToFormat(QImage.Format.Format_ARGB32)
        self.states = [Snapshot(QImage(self.image), self._next_revision)]
        self.index = 0
        self.saved_revision = self._next_revision
        self.path = path
        self.changed.emit()

    def commit(self, image: QImage | None = None):
        if image is not None:
            if image.isNull():
                raise ValueError("The picture is empty.")
            validate_size(image.width(), image.height())
            self.image = image.convertToFormat(QImage.Format.Format_ARGB32)
        if self.image == self.states[self.index].image:
            self.changed.emit()
            return
        self.states = self.states[:self.index + 1]
        self._next_revision += 1
        self.states.append(Snapshot(QImage(self.image), self._next_revision))
        self.index += 1
        # Always keep the current state and one undo, even for a large photo.
        total = sum(s.image.sizeInBytes() for s in self.states)
        while len(self.states) > 2 and (total > HISTORY_BYTES or len(self.states) > 80):
            total -= self.states.pop(0).image.sizeInBytes()
            self.index -= 1
        self.changed.emit()

    def undo(self):
        if self.can_undo:
            self.index -= 1
            self.image = QImage(self.states[self.index].image)
            self.changed.emit()

    def redo(self):
        if self.can_redo:
            self.index += 1
            self.image = QImage(self.states[self.index].image)
            self.changed.emit()

    def save(self, path: Path):
        write_image(self.image, path)
        self.path = path
        self.saved_revision = self.states[self.index].revision
        self.changed.emit()

    def crop(self, rect: QRect):
        rect = rect.intersected(self.image.rect())
        if rect.isEmpty():
            raise ValueError("Select an area of the picture first.")
        self.commit(self.image.copy(rect))

    def resize(self, width: int, height: int):
        validate_size(width, height)
        self.commit(self.image.scaled(width, height, Qt.AspectRatioMode.IgnoreAspectRatio,
                                      Qt.TransformationMode.SmoothTransformation))

    def resize_canvas(self, width: int, height: int, colour: QColor):
        result = blank_image(width, height, colour)
        painter = QPainter(result)
        painter.drawImage(0, 0, self.image)
        painter.end()
        self.commit(result)

    def rotate(self, degrees: int):
        self.commit(self.image.transformed(QTransform().rotate(degrees)))

    def flip(self, horizontal: bool):
        self.commit(self.image.mirrored(horizontal, not horizontal))
