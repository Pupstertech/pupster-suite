"""Single raster canvas. Temporary previews never become extra document layers."""
from __future__ import annotations

import math

from PySide6.QtCore import QPoint, QRect, QRectF, QSize, Qt, Signal
from PySide6.QtGui import QColor, QFont, QImage, QPainter, QPen
from PySide6.QtWidgets import QApplication, QWidget

from .document import Document, blank_image, flood_fill, validate_size
from .shapes import SHAPE_TOOLS, Shape, box_handles, resized_box


class Canvas(QWidget):
    position_changed = Signal(str)
    selection_changed = Signal()
    colour_picked = Signal(QColor, bool)
    text_requested = Signal(QPoint)

    def __init__(self, document: Document, parent=None):
        super().__init__(parent)
        self.doc = document
        self.tool = "brush"
        self.foreground = QColor("#16191e")
        self.background = QColor("white")
        self.brush_width = 5
        self.shape_fill = False
        self.zoom = 1.0
        self.selection = QRect()
        self._drawing = False
        self._selecting = False
        self._moving = False
        self._start = self._last = self._end = QPoint()
        self._stroke_colour = QColor(self.foreground)
        self._before: QImage | None = None
        self._floating: QImage | None = None
        self._float_source: QImage | None = None
        self._drag_offset = QPoint()
        self.active_shape: Shape | None = None
        self._shape_base: QImage | None = None
        self._shape_drag_handle: str | None = None
        self._shape_drag_before: Shape | None = None
        self._shape_drag_anchor = QPoint()
        self._resize_handle: str | None = None
        self._resize_original_rect = QRect()
        self.setMouseTracking(True)
        self.setFocusPolicy(Qt.FocusPolicy.StrongFocus)
        self.setCursor(Qt.CursorShape.CrossCursor)
        self.doc.changed.connect(self.refresh)
        self.refresh()

    def refresh(self):
        self.setFixedSize(QSize(max(1, round(self.doc.image.width() * self.zoom)),
                                max(1, round(self.doc.image.height() * self.zoom))))
        self.update()

    def set_zoom(self, value: float):
        self.zoom = min(8.0, max(0.05, value))
        self.refresh()

    def set_tool(self, tool: str):
        self.finish_operation()
        if tool != "select":
            self.selection = QRect()
            self.selection_changed.emit()
        self.tool = tool
        self.setCursor(Qt.CursorShape.IBeamCursor if tool == "text" else Qt.CursorShape.CrossCursor)
        self.update()

    def image_point(self, event, clamp=True):
        p = QPoint(math.floor(event.position().x() / self.zoom),
                   math.floor(event.position().y() / self.zoom))
        if clamp:
            p.setX(max(0, min(p.x(), self.doc.image.width() - 1)))
            p.setY(max(0, min(p.y(), self.doc.image.height() - 1)))
        return p

    @property
    def adjusting_shape(self):
        return self._shape_drag_handle is not None

    def _new_shape(self):
        return Shape(self.tool, QPoint(self._start), QPoint(self._end),
                     QColor(self._stroke_colour), QColor(self.background),
                     self.brush_width, self.shape_fill)

    def _handle_at(self, handles, screen_point):
        candidates = [(math.hypot(screen_point.x() - point.x() * self.zoom,
                                   screen_point.y() - point.y() * self.zoom), name)
                      for name, point in handles.items()]
        if not candidates:
            return None
        distance, name = min(candidates)
        return name if distance <= 6 else None

    @staticmethod
    def _handle_cursor(handle):
        if handle in ("nw", "se"):
            return Qt.CursorShape.SizeFDiagCursor
        if handle in ("ne", "sw"):
            return Qt.CursorShape.SizeBDiagCursor
        if handle in ("n", "s"):
            return Qt.CursorShape.SizeVerCursor
        if handle in ("w", "e"):
            return Qt.CursorShape.SizeHorCursor
        return Qt.CursorShape.SizeAllCursor

    def _shape_selection(self):
        self.selection = self.active_shape.painted_bounds.intersected(self.doc.image.rect())

    def _render_active_shape(self):
        # Repaint from the untouched picture, preserving the background and
        # the original outline thickness at every size.
        self.doc.image = QImage(self._shape_base)
        painter = QPainter(self.doc.image)
        self.active_shape.draw(painter)
        painter.end()
        self._shape_selection()
        self.update()

    def _forget_shape(self):
        if self.active_shape is not None:
            self.selection = QRect()
        self.active_shape = self._shape_base = self._shape_drag_before = None
        self._shape_drag_handle = None

    def _adjust_shape(self, point, modifiers):
        original = self._shape_drag_before
        if self._shape_drag_handle == "move":
            delta = point - self._shape_drag_anchor
            self.active_shape = original.copy()
            self.active_shape.start += delta
            self.active_shape.end += delta
        else:
            self.active_shape = original.adjusted(self._shape_drag_handle, point,
                bool(modifiers & Qt.KeyboardModifier.ShiftModifier))
        self._render_active_shape()

    def _adjust_selection(self, point, modifiers):
        rect = resized_box(self._resize_original_rect, self._resize_handle, point,
                           bool(modifiers & Qt.KeyboardModifier.ShiftModifier))
        try:
            validate_size(rect.width(), rect.height())
        except ValueError:
            return
        self.selection = rect
        self.update()

    def _draw_floating(self, painter):
        if self._floating is not None:
            painter.save()
            painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, True)
            painter.drawImage(QRectF(self.selection), self._floating, QRectF(self._floating.rect()))
            painter.restore()

    def _shape_end(self, point, modifiers):
        if modifiers & Qt.KeyboardModifier.ShiftModifier:
            dx, dy = point.x() - self._start.x(), point.y() - self._start.y()
            if self.tool in ("line", "arrow"):
                length = math.hypot(dx, dy)
                angle = round(math.atan2(dy, dx) / (math.pi / 4)) * math.pi / 4
                return self._start + QPoint(round(length * math.cos(angle)), round(length * math.sin(angle)))
            side = max(abs(dx), abs(dy))
            return self._start + QPoint(side if dx >= 0 else -side, side if dy >= 0 else -side)
        return point

    def paintEvent(self, event):
        painter = QPainter(self)
        # Checkerboard shows transparency while remaining independent of zoom.
        painter.fillRect(self.rect(), QColor("#ffffff"))
        tile = 12
        area = event.rect()
        for y in range(area.top() // tile * tile, area.bottom() + tile, tile):
            for x in range(area.left() // tile * tile, area.right() + tile, tile):
                if (x // tile + y // tile) % 2:
                    painter.fillRect(x, y, tile, tile, QColor("#e2e5e9"))
        painter.save()
        painter.scale(self.zoom, self.zoom)
        painter.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform, self.zoom < 1)
        painter.drawImage(0, 0, self.doc.image)
        self._draw_floating(painter)
        if self._drawing and self.tool in SHAPE_TOOLS:
            self._draw_shape(painter)
        outline = self.active_shape.bounds if self.active_shape is not None else self.selection
        line_shape = self.active_shape is not None and self.active_shape.tool in ("line", "arrow")
        if not outline.isEmpty() and not line_shape:
            # Cosmetic pens keep the selection readable at every zoom level.
            pen = QPen(QColor("white"), 1)
            pen.setCosmetic(True)
            painter.setPen(pen)
            painter.setBrush(Qt.BrushStyle.NoBrush)
            painter.drawRect(QRectF(outline).adjusted(0, 0, -0.5, -0.5))
            pen = QPen(QColor("#20242b"), 1, Qt.PenStyle.DashLine)
            pen.setCosmetic(True)
            painter.setPen(pen)
            painter.drawRect(QRectF(outline).adjusted(0, 0, -0.5, -0.5))
        painter.restore()
        handles = self.active_shape.handles() if self.active_shape is not None else (
            box_handles(self.selection) if self.tool == "select" and not self.selection.isEmpty() else {})
        painter.setPen(QPen(QColor("#20242b"), 1))
        painter.setBrush(QColor("#ffcc2e"))
        for point in handles.values():
            # Handles stay the same screen size when the canvas is zoomed.
            painter.drawRect(QRectF(point.x() * self.zoom - 3.5, point.y() * self.zoom - 3.5, 7, 7))
        painter.end()

    def _draw_shape(self, painter: QPainter):
        self._new_shape().draw(painter)

    def _stroke(self, first: QPoint, last: QPoint):
        painter = QPainter(self.doc.image)
        pencil = self.tool == "pencil"
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, not pencil)
        colour = self.background if self.tool == "eraser" else self._stroke_colour
        if self.tool == "eraser":
            painter.setCompositionMode(QPainter.CompositionMode.CompositionMode_Source)
        pen = QPen(colour, 1 if pencil else self.brush_width, Qt.PenStyle.SolidLine,
                   Qt.PenCapStyle.SquareCap if pencil else Qt.PenCapStyle.RoundCap,
                   Qt.PenJoinStyle.RoundJoin)
        painter.setPen(pen)
        if first == last:
            painter.drawPoint(first)
        else:
            painter.drawLine(first, last)
        painter.end()
        self.update()

    def mousePressEvent(self, event):
        if event.button() not in (Qt.MouseButton.LeftButton, Qt.MouseButton.RightButton):
            return
        self.setFocus()
        point = self.image_point(event)
        if self.active_shape is not None:
            handle = self._handle_at(self.active_shape.handles(), event.position())
            inside = self.active_shape.contains(point, 5 / self.zoom)
            if event.button() == Qt.MouseButton.LeftButton and (handle or inside):
                self._shape_drag_handle = handle or "move"
                self._shape_drag_before = self.active_shape.copy()
                self._shape_drag_anchor = point
                self.setCursor(self._handle_cursor(handle) if handle else Qt.CursorShape.ClosedHandCursor)
                return
            self.finish_operation()
        self._stroke_colour = QColor(self.background if event.button() == Qt.MouseButton.RightButton else self.foreground)
        if self.tool == "picker":
            self.colour_picked.emit(self.doc.image.pixelColor(point), event.button() == Qt.MouseButton.RightButton)
            return
        if self.tool == "fill":
            QApplication.setOverrideCursor(Qt.CursorShape.WaitCursor)
            try:
                image = flood_fill(self.doc.image, point.x(), point.y(), self._stroke_colour)
                if image is not None:
                    self.doc.commit(image)
            finally:
                QApplication.restoreOverrideCursor()
            return
        if self.tool == "text":
            self.text_requested.emit(point)
            return
        if self.tool == "select":
            handle = self._handle_at(box_handles(self.selection), event.position()) if not self.selection.isEmpty() else None
            if handle and event.button() == Qt.MouseButton.LeftButton:
                self._start_float()
                self._resize_handle = handle
                self._resize_original_rect = QRect(self.selection)
                self.setCursor(self._handle_cursor(handle))
            elif self.selection.contains(point):
                self._start_float()
                self._drag_offset = point - self.selection.topLeft()
                self._moving = True
                self.setCursor(Qt.CursorShape.ClosedHandCursor)
            else:
                self.finish_operation()
                self._start = point
                self.selection = QRect()
                self._selecting = True
            self.selection_changed.emit()
            return
        self.finish_operation()
        self.selection = QRect()
        self._before = QImage(self.doc.image)
        self._start = self._last = self._end = point
        self._drawing = True
        if self.tool in ("pencil", "brush", "eraser"):
            self._stroke(point, point)
        self.update()

    def mouseMoveEvent(self, event):
        point = self.image_point(event)
        self.position_changed.emit(f"{point.x()}, {point.y()} px")
        if self.adjusting_shape:
            self._adjust_shape(point, event.modifiers())
        elif self._resize_handle is not None:
            self._adjust_selection(point, event.modifiers())
        elif self._moving:
            origin = self.image_point(event, clamp=False) - self._drag_offset
            self.selection.moveTopLeft(origin)
            self.update()
        elif self._selecting:
            self.selection = QRect(self._start, point).normalized().intersected(self.doc.image.rect())
            self.update()
        elif self._drawing:
            self._end = self._shape_end(point, event.modifiers())
            if self.tool in ("pencil", "brush", "eraser"):
                self._stroke(self._last, point)
                self._last = point
            self.update()
        else:
            handles = self.active_shape.handles() if self.active_shape is not None else (
                box_handles(self.selection) if self.tool == "select" and not self.selection.isEmpty() else {})
            handle = self._handle_at(handles, event.position())
            movable = self.active_shape.contains(point, 5 / self.zoom) if self.active_shape is not None else (
                self.tool == "select" and self.selection.contains(point))
            self.setCursor(self._handle_cursor(handle) if handle else Qt.CursorShape.SizeAllCursor if movable else
                           Qt.CursorShape.IBeamCursor if self.tool == "text" else Qt.CursorShape.CrossCursor)

    def mouseReleaseEvent(self, event):
        if event.button() not in (Qt.MouseButton.LeftButton, Qt.MouseButton.RightButton):
            return
        if self.adjusting_shape:
            self._adjust_shape(self.image_point(event), event.modifiers())
            self._shape_drag_handle = self._shape_drag_before = None
            self.doc.commit()
            self.selection_changed.emit()
            return
        if self._resize_handle is not None:
            self._adjust_selection(self.image_point(event), event.modifiers())
            self._resize_handle = None
        if self._drawing:
            self._end = self._shape_end(self.image_point(event), event.modifiers())
            if self.tool in ("pencil", "brush", "eraser"):
                self._stroke(self._last, self._end)
            elif self._start != self._end:
                self._shape_base = QImage(self._before)
                self.active_shape = self._new_shape()
                self._render_active_shape()
            self._drawing = False
            self._before = None
            self.doc.commit()
        self._selecting = self._moving = False
        self.setCursor(Qt.CursorShape.CrossCursor)
        self.selection_changed.emit()
        self.update()

    def _start_float(self):
        if self._floating is not None or self.selection.isEmpty():
            return
        self._float_source = QImage(self.doc.image)
        self._floating = self.doc.image.copy(self.selection)
        painter = QPainter(self.doc.image)
        painter.setCompositionMode(QPainter.CompositionMode.CompositionMode_Source)
        painter.fillRect(self.selection, self.background)
        painter.end()

    def finish_operation(self):
        if self.adjusting_shape:
            self.doc.commit()
        self._forget_shape()
        self._resize_handle = None
        if self._drawing:
            if self.tool in SHAPE_TOOLS:
                painter = QPainter(self.doc.image)
                self._draw_shape(painter)
                painter.end()
            self._drawing = False
            self._before = None
            self.doc.commit()
        self._moving = self._selecting = False
        if self._floating is not None:
            painter = QPainter(self.doc.image)
            self._draw_floating(painter)
            painter.end()
            self._floating = self._float_source = None
            self.selection = self.selection.intersected(self.doc.image.rect())
            self.doc.commit()
        self.selection_changed.emit()
        self.update()

    def cancel_operation(self):
        if self.adjusting_shape:
            self.active_shape = self._shape_drag_before
            self._shape_drag_handle = self._shape_drag_before = None
            self._render_active_shape()
            self.selection_changed.emit()
            return
        if self._before is not None:
            self.doc.image = self._before
        if self._float_source is not None:
            self.doc.image = self._float_source
        self._before = self._floating = self._float_source = None
        self._resize_handle = None
        self._forget_shape()
        self._drawing = self._moving = self._selecting = False
        self.selection = QRect()
        self.refresh()
        self.selection_changed.emit()

    def clear_selection(self):
        self.finish_operation()
        self.selection = QRect()
        self.selection_changed.emit()
        self.update()

    def select_all(self):
        self.set_tool("select")
        self.selection = self.doc.image.rect()
        self.selection_changed.emit()
        self.update()

    def selected_image(self):
        rect = QRect(self.selection)
        self.finish_operation()
        self.selection = rect.intersected(self.doc.image.rect())
        self.selection_changed.emit()
        return None if self.selection.isEmpty() else self.doc.image.copy(self.selection)

    def delete_selection(self):
        if self.selection.isEmpty():
            return
        if self.active_shape is not None:
            original = QImage(self._shape_base)
            self._forget_shape()
            self.doc.image = original
        elif self._floating is not None:
            self._floating = self._float_source = None
        else:
            painter = QPainter(self.doc.image)
            painter.setCompositionMode(QPainter.CompositionMode.CompositionMode_Source)
            painter.fillRect(self.selection, self.background)
            painter.end()
        self.selection = QRect()
        self._resize_handle = None
        self.doc.commit()
        self.selection_changed.emit()

    def paste_image(self, image: QImage):
        self.finish_operation()
        validate_size(image.width(), image.height())
        width = max(image.width(), self.doc.image.width())
        height = max(image.height(), self.doc.image.height())
        validate_size(width, height)
        self._float_source = QImage(self.doc.image)
        if width != self.doc.image.width() or height != self.doc.image.height():
            expanded = blank_image(width, height, self.background)
            painter = QPainter(expanded)
            painter.drawImage(0, 0, self.doc.image)
            painter.end()
            self.doc.image = expanded
        self.tool = "select"
        self._floating = image.convertToFormat(QImage.Format.Format_ARGB32)
        self.selection = QRect(QPoint(0, 0), image.size())
        self.refresh()
        self.selection_changed.emit()

    def add_text(self, point: QPoint, text: str, font: QFont):
        if not text:
            return
        painter = QPainter(self.doc.image)
        painter.setRenderHint(QPainter.RenderHint.TextAntialiasing)
        painter.setFont(font)
        painter.setPen(self.foreground)
        metrics = painter.fontMetrics()
        for i, line in enumerate(text.splitlines()):
            painter.drawText(point.x(), point.y() + metrics.ascent() + i * metrics.lineSpacing(), line)
        painter.end()
        self.doc.commit()

    def leaveEvent(self, event):
        self.position_changed.emit("")
        super().leaveEvent(event)

    def contextMenuEvent(self, event):
        event.accept()
