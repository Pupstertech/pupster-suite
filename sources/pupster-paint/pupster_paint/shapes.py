"""Geometry and drawing for the shape currently being adjusted on the canvas."""
from __future__ import annotations

from dataclasses import dataclass, replace
import math

from PySide6.QtCore import QPoint, QPointF, QRect, Qt
from PySide6.QtGui import QColor, QPainter, QPen, QPolygonF

SHAPE_TOOLS = {"line", "arrow", "rectangle", "ellipse"}


def box_handles(rect: QRect) -> dict[str, QPoint]:
    left, top, right, bottom = rect.left(), rect.top(), rect.right(), rect.bottom()
    middle_x, middle_y = (left + right) // 2, (top + bottom) // 2
    return {"nw": QPoint(left, top), "ne": QPoint(right, top),
            "se": QPoint(right, bottom), "sw": QPoint(left, bottom),
            "n": QPoint(middle_x, top), "e": QPoint(right, middle_y),
            "s": QPoint(middle_x, bottom), "w": QPoint(left, middle_y)}


def resized_box(original: QRect, handle: str, point: QPoint, keep_aspect=False) -> QRect:
    """Keep the opposite edge fixed; crossing it stops at a two-pixel size."""
    left, top, right, bottom = original.left(), original.top(), original.right(), original.bottom()
    if "w" in handle:
        left = min(point.x(), right - 1)
    if "e" in handle:
        right = max(point.x(), left + 1)
    if "n" in handle:
        top = min(point.y(), bottom - 1)
    if "s" in handle:
        bottom = max(point.y(), top + 1)
    if keep_aspect:
        ratio = max(1, original.width() - 1) / max(1, original.height() - 1)
        width, height = right - left, bottom - top
        if len(handle) == 2:
            if width / max(1, height) >= ratio:
                height = max(1, round(width / ratio))
            else:
                width = max(1, round(height * ratio))
            if "w" in handle:
                left = right - width
            else:
                right = left + width
            if "n" in handle:
                top = bottom - height
            else:
                bottom = top + height
        elif handle in ("e", "w"):
            height = max(1, round(width / ratio))
            top = original.center().y() - height // 2
            bottom = top + height
        else:
            width = max(1, round(height * ratio))
            left = original.center().x() - width // 2
            right = left + width
    return QRect(QPoint(left, top), QPoint(right, bottom))


@dataclass
class Shape:
    tool: str
    start: QPoint
    end: QPoint
    colour: QColor
    background: QColor
    width: int
    filled: bool

    def copy(self):
        return replace(self, start=QPoint(self.start), end=QPoint(self.end),
                       colour=QColor(self.colour), background=QColor(self.background))

    @property
    def bounds(self):
        return QRect(self.start, self.end).normalized()

    @property
    def painted_bounds(self):
        padding = math.ceil(self.width / 2) + 2
        if self.tool == "arrow":
            padding += max(12, self.width * 3)
        return self.bounds.adjusted(-padding, -padding, padding, padding)

    def handles(self):
        if self.tool in ("line", "arrow"):
            return {"start": QPoint(self.start), "end": QPoint(self.end)}
        return box_handles(self.bounds)

    def contains(self, point: QPoint, tolerance: float):
        if self.tool not in ("line", "arrow"):
            return self.bounds.adjusted(-round(tolerance), -round(tolerance),
                                        round(tolerance), round(tolerance)).contains(point)
        dx, dy = self.end.x() - self.start.x(), self.end.y() - self.start.y()
        denominator = dx * dx + dy * dy
        fraction = 0 if denominator == 0 else max(0, min(1,
            ((point.x() - self.start.x()) * dx + (point.y() - self.start.y()) * dy) / denominator))
        distance = math.hypot(point.x() - self.start.x() - fraction * dx,
                              point.y() - self.start.y() - fraction * dy)
        return distance <= tolerance + self.width / 2

    def adjusted(self, handle: str, point: QPoint, shift=False):
        result = self.copy()
        if self.tool in ("line", "arrow"):
            fixed = self.end if handle == "start" else self.start
            if shift:
                dx, dy = point.x() - fixed.x(), point.y() - fixed.y()
                length = math.hypot(dx, dy)
                angle = round(math.atan2(dy, dx) / (math.pi / 4)) * math.pi / 4
                point = fixed + QPoint(round(length * math.cos(angle)), round(length * math.sin(angle)))
            if handle == "start":
                result.start = QPoint(point)
            else:
                result.end = QPoint(point)
        else:
            rect = resized_box(self.bounds, handle, point, shift)
            result.start, result.end = rect.topLeft(), rect.bottomRight()
        return result

    def draw(self, painter: QPainter):
        painter.save()
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)
        painter.setPen(QPen(self.colour, self.width, Qt.PenStyle.SolidLine,
                            Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin))
        painter.setBrush(self.background if self.filled else Qt.BrushStyle.NoBrush)
        if self.tool in ("line", "arrow"):
            painter.drawLine(self.start, self.end)
            if self.tool == "arrow" and self.start != self.end:
                angle = math.atan2(self.end.y() - self.start.y(), self.end.x() - self.start.x())
                size = max(12, self.width * 3)
                points = [QPointF(self.end)]
                for offset in (-.5, .5):
                    points.append(QPointF(self.end.x() - size * math.cos(angle + offset),
                                          self.end.y() - size * math.sin(angle + offset)))
                painter.setBrush(self.colour)
                painter.drawPolygon(QPolygonF(points))
        elif self.tool == "rectangle":
            painter.drawRect(self.bounds)
        else:
            painter.drawEllipse(self.bounds)
        painter.restore()
