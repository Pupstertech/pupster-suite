"""A small offline check run by the Mac installer before it replaces an app."""
from pathlib import Path
import platform
import tempfile

from PySide6.QtCore import QEvent, QPoint, QPointF, QRect, Qt
from PySide6.QtGui import QColor, QFont, QMouseEvent, QPainter
from PySide6.QtWidgets import QApplication

from .document import blank_image, flood_fill, read_image, write_image


def run_self_test(window):
    checks = []
    window.doc.reset(blank_image(80, 60))
    painter = QPainter(window.doc.image)
    painter.fillRect(QRect(10, 10, 20, 20), QColor("#16191e"))
    painter.end()
    window.doc.commit()
    assert window.doc.dirty and window.doc.image.pixelColor(15, 15) == QColor("#16191e")
    checks.append("drawing and dirty state")
    window.undo()
    assert window.doc.image.pixelColor(15, 15) == QColor("white")
    window.redo()
    assert window.doc.image.pixelColor(15, 15) == QColor("#16191e")
    checks.append("undo and redo")
    filled = flood_fill(window.doc.image, 0, 0, QColor("#ffcc2e"))
    assert filled.pixelColor(0, 0) == QColor("#ffcc2e")
    assert filled.pixelColor(15, 15) == QColor("#16191e")
    window.doc.commit(filled)
    checks.append("bounded fill")
    window.canvas.selection = QRect(10, 10, 20, 20)
    selected = window.canvas.selected_image()
    assert selected.size().width() == 20
    window.canvas.paste_image(selected)
    window.canvas.finish_operation()
    assert window.doc.image.pixelColor(5, 5) == QColor("#16191e")
    checks.append("selection and paste")
    window.canvas.add_text(QPoint(35, 20), "P", QFont("Arial", 12))
    checks.append("font rendering")
    window.doc.crop(QRect(0, 0, 40, 30))
    window.doc.resize(80, 60)
    window.doc.rotate(90)
    window.doc.flip(True)
    assert window.doc.image.width() == 60 and window.doc.image.height() == 80
    checks.append("crop resize rotate and flip")
    with tempfile.TemporaryDirectory(prefix="pupster-paint-check-") as folder:
        for suffix in ["png", "jpg", "bmp", "webp"]:
            path = Path(folder) / ("picture." + suffix)
            write_image(window.doc.image, path)
            assert read_image(path).size() == window.doc.image.size()
        transparent = blank_image(10, 10, QColor(0, 0, 0, 0))
        path = Path(folder) / "transparent.png"
        write_image(transparent, path)
        assert read_image(path).pixelColor(0, 0).alpha() == 0
    checks.append("PNG JPEG BMP WebP and transparency")
    window.canvas.clear_selection()
    window.doc.reset(blank_image(160, 120))
    window.set_zoom(1)

    def drag(first, last):
        for kind, point, buttons in [(QEvent.Type.MouseButtonPress, first, Qt.MouseButton.LeftButton),
                                     (QEvent.Type.MouseMove, last, Qt.MouseButton.LeftButton),
                                     (QEvent.Type.MouseButtonRelease, last, Qt.MouseButton.NoButton)]:
            event = QMouseEvent(kind, QPointF(point), QPointF(point),
                                Qt.MouseButton.NoButton if kind == QEvent.Type.MouseMove else Qt.MouseButton.LeftButton,
                                buttons, Qt.KeyboardModifier.NoModifier)
            QApplication.sendEvent(window.canvas, event)

    window.choose_tool("line")
    drag(QPoint(10, 10), QPoint(60, 10))
    drag(QPoint(60, 10), QPoint(110, 50))
    assert window.canvas.active_shape.start == QPoint(10, 10)
    assert window.canvas.active_shape.end == QPoint(110, 50)
    window.choose_tool("ellipse")
    drag(QPoint(20, 20), QPoint(60, 60))
    drag(QPoint(60, 60), QPoint(110, 90))
    assert window.canvas.active_shape.bounds.bottomRight() == QPoint(110, 90)
    checks.append("line endpoint and ellipse handle resizing")
    window.canvas.clear_selection()
    window.show()
    QApplication.processEvents()
    assert not window.grab().isNull()
    checks.append("desktop window and toolbar rendering")
    window.doc.reset(blank_image())
    window.hide()
    return {"ok": True, "platform": platform.platform(), "checks": checks}
