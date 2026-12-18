"""Checks also run by the Mac installer, using its actual bundled runtime."""
import json
from decimal import Decimal
from .engine import calculate, business


def run(application) -> int:
    from .app import CalculatorWindow
    window = None
    checks = []
    try:
        for expression, expected in [("0.1+0.2", "0.3"), ("2+3*4", "14"),
                                     ("200+10%", "220"), ("200*10%", "20"), ("sqrt(144)", "12")]:
            assert calculate(expression) == Decimal(expected), expression
            checks.append(expression)
        assert business("GST", "115", "15", included=True).value == Decimal("100.00")
        assert business("Profit margin", "80", "20").value == Decimal("100.00")
        checks.extend(["GST extraction", "profit margin"])
        window = CalculatorWindow(None)
        window.show()
        application.processEvents()
        for key in ["1", "2", "+", "3", "="]:
            window.buttons[key].click()
        assert window.display.text() == "15"
        assert len(window.history.items) == 1
        window.tabs.setCurrentIndex(1)
        window.amount_input.setText("115")
        window.gst_direction.setCurrentIndex(1)
        assert window.calculate_business().value == Decimal("100.00")
        application.processEvents()
        assert not window.grab().isNull()
        checks.extend(["button entry", "business window", "window rendering"])
        print(json.dumps({"ok": True, "checks": checks, "history_saved": False}))
        return 0
    except Exception as error:
        print(json.dumps({"ok": False, "checks": checks, "error": str(error)}))
        return 1
    finally:
        if window is not None:
            window.close()
