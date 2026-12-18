"""Read-only device enumeration and destination protection. No repair commands."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import struct
import sys
from .models import Drive


def discover_drives():
    if sys.platform == 'darwin':
        from .macos import discover_drives as mac_drives
        return mac_drives()
    if os.name != "nt":
        return []  # Windows is the supported desktop host.
    # Queries only: never initialize, format, mount, repair or change attributes.
    script = r"""
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $all = @(Get-Disk | ForEach-Object {
        $d = $_
        $parts = @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue)
        $vols = @($parts | Get-Volume -ErrorAction SilentlyContinue)
        [PSCustomObject]@{
            number = [int]$d.Number; label = [string]$d.FriendlyName;
            size = [long]$d.Size; system = [bool]($d.IsSystem -or $d.IsBoot);
            readonly = [bool]$d.IsReadOnly;
            mounts = @($parts | Where-Object DriveLetter | ForEach-Object { "$($_.DriveLetter):\" });
            formats = [string](($vols | Where-Object FileSystemType | ForEach-Object { [string]$_.FileSystemType } | Select-Object -Unique) -join ', ')
        }
    })
    ConvertTo-Json -InputObject $all -Depth 5 -Compress
    """
    flags = subprocess.CREATE_NO_WINDOW
    result = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
                            capture_output=True, timeout=30, creationflags=flags)
    if result.returncode:
        raise RuntimeError("Windows could not list physical drives. Try running Recovery as administrator.\n" +
                           result.stderr.decode(errors="replace")[-1200:])
    raw = result.stdout.decode("utf-8-sig", errors="replace").strip()
    # Windows PowerShell may use a legacy output codepage for drive labels.
    data = json.loads(raw or "[]")
    if isinstance(data, dict):
        data = [data]
    drives = [Drive(path=f"\\\\.\\PhysicalDrive{d['number']}", label=d['label'] or f"Disk {d['number']}",
                  size=d['size'], formats=d['formats'] or "Unrecognised / not mounted",
                  number=d['number'], mounts=d.get('mounts') or [], system=d['system'], readonly=d['readonly'])
            for d in data]
    for drive in drives:
        try:
            detected = detect_filesystems(drive.path)
            if detected:
                drive.formats = ', '.join(detected)
        except OSError:
            pass
    return drives


def detect_filesystems(path):
    """Read partition/file-system signatures without mounting or writing."""
    found = []
    with open(path, 'rb', buffering=0) as f:
        first = f.read(4096)
        offsets = {0}
        if first[510:512] == b'\x55\xaa':
            for index in range(4):
                entry = first[446 + index * 16:462 + index * 16]
                if len(entry) == 16 and entry[4] not in (0, 0xee):
                    offsets.add(struct.unpack_from('<I', entry, 8)[0] * 512)
        for sector in (512, 4096):
            f.seek(sector)
            header = f.read(sector)
            if header[:8] != b'EFI PART' or len(header) < 92:
                continue
            table_lba = struct.unpack_from('<Q', header, 72)[0]
            count, size = struct.unpack_from('<II', header, 80)
            if not 128 <= size <= 4096 or table_lba > 1024 * 1024:
                continue
            f.seek(table_lba * sector)
            table = f.read(min(count, 256) * size)
            for index in range(min(count, 256)):
                entry = table[index * size:(index + 1) * size]
                if len(entry) >= 40 and entry[:16] != b'\0' * 16:
                    offsets.add(struct.unpack_from('<Q', entry, 32)[0] * sector)
        for offset in sorted(offsets):
            try:
                f.seek(offset)
                data = f.read(4096)
            except (OSError, ValueError, OverflowError):
                continue
            name = ''
            if data[:6] == b'LUKS\xba\xbe': name = 'Encrypted (LUKS)'
            elif data[3:11] == b'-FVE-FS-': name = 'Encrypted (BitLocker)'
            elif data[3:11] == b'NTFS    ': name = 'NTFS'
            elif data[3:11] == b'EXFAT   ': name = 'exFAT'
            elif data[82:90] == b'FAT32   ': name = 'FAT32'
            elif data[54:62] in (b'FAT16   ', b'FAT12   '): name = 'FAT'
            elif data[32:36] == b'NXSB': name = 'APFS'
            elif data[1024:1026] in (b'H+', b'HX', b'BD'): name = 'HFS / HFS+'
            elif data[1080:1082] == b'\x53\xef': name = 'Linux ext2/3/4'
            if name and name not in found:
                found.append(name)
    return found


def physical_disks_for_path(path):
    """Resolve ALL backing disk numbers, including spanned Windows volumes.

    Fail closed when the destination cannot be mapped (e.g. network path).
    """
    if sys.platform == 'darwin':
        from .macos import physical_disks_for_path as mac_map
        return mac_map(path)
    if os.name != "nt":
        raise OSError("Physical disk mapping requires Windows")
    from ctypes import wintypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetVolumePathNameW.argtypes = [wintypes.LPCWSTR, wintypes.LPWSTR, wintypes.DWORD]
    kernel.GetVolumePathNameW.restype = wintypes.BOOL
    kernel.GetVolumeNameForVolumeMountPointW.argtypes = [wintypes.LPCWSTR, wintypes.LPWSTR, wintypes.DWORD]
    kernel.GetVolumeNameForVolumeMountPointW.restype = wintypes.BOOL
    kernel.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                                  wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    kernel.CreateFileW.restype = wintypes.HANDLE
    kernel.DeviceIoControl.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD,
                                       ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD), ctypes.c_void_p]
    kernel.DeviceIoControl.restype = wintypes.BOOL
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    existing = Path(path).resolve()
    while not existing.exists() and existing != existing.parent:
        existing = existing.parent
    mount = ctypes.create_unicode_buffer(32768)
    volume = ctypes.create_unicode_buffer(32768)
    if not kernel.GetVolumePathNameW(str(existing), mount, len(mount)):
        raise ctypes.WinError(ctypes.get_last_error())
    if not kernel.GetVolumeNameForVolumeMountPointW(mount.value, volume, len(volume)):
        raise OSError("Use a local destination drive; Windows could not resolve this volume.")
    handle = kernel.CreateFileW(volume.value.rstrip("\\"), 0, 3, None, 3, 0, None)
    if handle == wintypes.HANDLE(-1).value:
        raise ctypes.WinError(ctypes.get_last_error())

    class Extent(ctypes.Structure):
        _fields_ = [("DiskNumber", wintypes.DWORD), ("StartingOffset", ctypes.c_longlong),
                    ("ExtentLength", ctypes.c_longlong)]

    class Extents(ctypes.Structure):
        _fields_ = [("NumberOfDiskExtents", wintypes.DWORD), ("Extents", Extent * 256)]

    try:
        out = Extents()
        returned = wintypes.DWORD()
        if not kernel.DeviceIoControl(handle, 0x00560000, None, 0, ctypes.byref(out),
                                      ctypes.sizeof(out), ctypes.byref(returned), None):
            raise ctypes.WinError(ctypes.get_last_error())
        if not 0 < out.NumberOfDiskExtents <= 256:
            raise OSError("Unsupported volume layout")
        return {out.Extents[i].DiskNumber for i in range(out.NumberOfDiskExtents)}
    finally:
        kernel.CloseHandle(handle)


def is_within(path, parent):
    try:
        Path(path).resolve().relative_to(Path(parent).resolve())
        return True
    except ValueError:
        return False


def validate_destination(config, app_dir=None, mapper=None):
    """Validate BEFORE creating a job, logs, folders or databases."""
    source, dest = Path(config.source), Path(config.destination).resolve()
    mapper = mapper or physical_disks_for_path
    if not config.categories:
        raise ValueError("Select at least one file type.")
    if config.mode == "folder":
        if not source.is_dir():
            raise ValueError("Choose an existing folder to organise.")
        if is_within(dest, source) or is_within(source, dest):
            raise ValueError("The source and destination folders must be separate, without nesting.")
        if (os.name == "nt" or sys.platform == 'darwin') and mapper(source) & mapper(dest):
            raise ValueError("Choose a destination on a different physical drive.")
    elif config.source_number >= 0:
        source_disks = {config.source_number}
        if source_disks & mapper(dest):
            raise ValueError("The destination is on the source drive. Choose a different physical drive.")
        if app_dir and source_disks & mapper(app_dir):
            raise ValueError("Recovery is running from the source drive. Move the app to another drive first.")
        system = (os.environ.get("SystemDrive", "C:") + "\\") if os.name == "nt" else "/"
        if source_disks & mapper(system):
            raise ValueError("This version does not scan its running system drive. Connect it to another computer.")
    else:
        if not source.is_file():
            raise ValueError("Select an existing raw disk image (.dd, .img or .raw).")
        if source.resolve() == dest:
            raise ValueError("The destination cannot be the source image.")
        # A read-only disk-image file is already isolated from the original
        # medium. Saving beside it is safe; outputs never replace the image.
    existing = dest
    while not existing.exists() and existing != existing.parent:
        existing = existing.parent
    if not existing.is_dir():
        raise ValueError("The destination is not a folder.")
    if os.name == "nt" and (str(dest).startswith("\\\\") or not dest.drive):
        raise ValueError("Use a local destination drive in this version.")
    return dest


def available_for_read(path):
    """Do not inspect a recovery file while Windows still has it open."""
    if os.name != "nt":
        return True
    from ctypes import wintypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p,
                                  wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    kernel.CreateFileW.restype = wintypes.HANDLE
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    handle = kernel.CreateFileW(str(Path(path).resolve()), 0x80000000, 0, None, 3, 0, None)
    if handle == wintypes.HANDLE(-1).value:
        return False
    kernel.CloseHandle(handle)
    return True
