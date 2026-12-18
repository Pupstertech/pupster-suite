"""Apply the same supplied logo to the live macOS Dock icon."""
from pathlib import Path
import ctypes
import os
import sys


def apply_dock_icon():
    if sys.platform != "darwin":
        return
    root = Path(__file__).resolve().parent
    library = ctypes.CDLL(str(root / "pupster-dock.dylib"))
    function = library.pupster_apply_dock_icon
    function.argtypes = [ctypes.c_char_p]
    function.restype = ctypes.c_int
    result = function(os.fsencode(root / "pupster-brand.png"))
    if result:
        raise RuntimeError("The Pupster Dock logo could not be loaded (" + str(result) + ").")
