"""Small, original vector tool icons drawn with Qt, without extra dependencies."""
from PySide6.QtCore import QPointF, QRectF, Qt
from PySide6.QtGui import QColor, QFont, QIcon, QPainter, QPen, QPixmap, QPolygonF


def icon(name: str, size=32) -> QIcon:
    # PUPSTER_OFFICIAL_BRAND_1_0_1: app badges use the supplied mark.
    if name == "app":
        from pathlib import Path
        result = QIcon(str(Path(__file__).with_name("pupster-brand.png")))
        if result.isNull():
            raise RuntimeError("The Pupster Paint logo resource is missing.")
        return result
    pixmap = QPixmap(size * 2, size * 2)
    pixmap.setDevicePixelRatio(2)
    pixmap.fill(Qt.GlobalColor.transparent)
    p = QPainter(pixmap)
    p.setRenderHint(QPainter.RenderHint.Antialiasing)
    p.scale(size / 32, size / 32)
    ink = QColor("#20242b")
    p.setPen(QPen(ink, 1.8, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap, Qt.PenJoinStyle.RoundJoin))
    p.setBrush(Qt.BrushStyle.NoBrush)
    if name in ("pencil", "brush", "picker"):
        p.save()
        p.translate(16, 16)
        p.rotate(40)
        p.setBrush(QColor("#f9c82d") if name != "picker" else QColor("#8fd6ef"))
        p.drawRoundedRect(QRectF(-3.5, -12, 7, 18), 1, 1)
        p.drawPolygon(QPolygonF([QPointF(-3.5, 6), QPointF(0, 12), QPointF(3.5, 6)]))
        p.drawLine(-3, -7, 3, -7)
        p.restore()
        if name == "brush":
            p.drawArc(QRectF(3, 21, 10, 7), 180 * 16, 190 * 16)
    elif name == "eraser":
        p.save()
        p.translate(16, 16)
        p.rotate(40)
        p.setBrush(QColor("#f4c65e"))
        p.drawRoundedRect(QRectF(-6, -10, 12, 20), 2, 2)
        p.setBrush(QColor("#ffffff"))
        p.drawRect(QRectF(-6, 0, 12, 8))
        p.restore()
    elif name == "fill":
        p.save()
        p.translate(13, 15)
        p.rotate(-40)
        p.setBrush(QColor("#f9c82d"))
        p.drawRoundedRect(QRectF(-7, -6, 14, 13), 2, 2)
        p.drawArc(QRectF(-5, -12, 10, 12), 0, 180 * 16)
        p.restore()
        p.setBrush(QColor("#f9c82d"))
        p.drawEllipse(QRectF(23, 21, 5, 7))
    elif name == "text":
        p.setFont(QFont("Sans Serif", 23))
        p.drawText(QRectF(0, 0, 32, 32), Qt.AlignmentFlag.AlignCenter, "A")
    elif name == "select":
        p.setPen(QPen(ink, 1.5, Qt.PenStyle.DashLine))
        p.drawRect(QRectF(5, 6, 22, 20))
    elif name in ("rectangle", "ellipse"):
        p.drawRect(QRectF(4, 7, 24, 18)) if name == "rectangle" else p.drawEllipse(QRectF(4, 6, 24, 20))
    elif name in ("line", "arrow"):
        p.drawLine(5, 26, 26, 5)
        if name == "arrow":
            p.drawLine(14, 5, 26, 5)
            p.drawLine(26, 5, 26, 17)
    elif name == "crop":
        p.drawPolyline(QPolygonF([QPointF(9, 3), QPointF(9, 23), QPointF(29, 23)]))
        p.drawPolyline(QPolygonF([QPointF(3, 9), QPointF(23, 9), QPointF(23, 29)]))
    elif name == "resize":
        p.drawRect(QRectF(4, 12, 16, 15))
        p.drawLine(17, 15, 28, 4)
        p.drawLine(20, 4, 28, 4)
        p.drawLine(28, 4, 28, 12)
    elif name == "rotate":
        p.drawArc(QRectF(5, 5, 22, 22), 20 * 16, 285 * 16)
        p.drawLine(27, 8, 28, 17)
        p.drawLine(28, 17, 20, 15)
    elif name in ("undo", "redo"):
        if name == "redo":
            p.translate(32, 0)
            p.scale(-1, 1)
        p.drawArc(QRectF(6, 9, 21, 18), 0, 210 * 16)
        p.drawLine(6, 17, 5, 7)
        p.drawLine(5, 7, 15, 10)
    elif name == "save":
        p.setBrush(QColor("#f9c82d"))
        p.drawRoundedRect(QRectF(5, 4, 22, 24), 2, 2)
        p.setBrush(QColor("white"))
        p.drawRect(QRectF(10, 4, 11, 8))
        p.drawRect(QRectF(10, 19, 12, 9))
    elif name == "open":
        p.setBrush(QColor("#f9c82d"))
        p.drawPolygon(QPolygonF([QPointF(3, 9), QPointF(12, 9), QPointF(15, 12), QPointF(27, 12), QPointF(27, 27), QPointF(3, 27)]))
        p.drawLine(3, 15, 27, 15)
    elif name == "new":
        p.setBrush(QColor("white"))
        p.drawRect(QRectF(7, 3, 19, 26))
        p.drawLine(11, 16, 22, 16)
        p.drawLine(16, 11, 16, 22)
    p.end()
    return QIcon(pixmap)
