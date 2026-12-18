"""Read-only macOS disk discovery, APFS physical-store mapping and disk access.

The GUI stays under the user's account. A narrowly scoped authorised helper
opens a selected raw device read-only and passes that descriptor to PhotoRec.
"""
import array
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shlex
import socket
import subprocess
import sys
import tempfile
import time

from .models import Drive

DISKUTIL = '/usr/sbin/diskutil'


def diskutil_plist(*args):
    result = subprocess.run([DISKUTIL, *args], capture_output=True, timeout=25)
    if result.returncode:
        raise OSError('macOS could not inspect this disk or volume: ' + result.stderr.decode(errors='replace')[-500:])
    if len(result.stdout) > 8 * 1024 * 1024:
        raise OSError('Disk information is unexpectedly large.')
    return plistlib.loads(result.stdout)


def existing_ancestor(path):
    path = Path(path).resolve()
    while not path.exists() and path.parent != path:
        path = path.parent
    return path


def disk_number(identifier):
    match = re.fullmatch(r'(?:/dev/)?r?disk(\d+)(?:s\d+)*', str(identifier))
    if not match:
        raise OSError('macOS returned an unsupported disk identifier.')
    return int(match.group(1))


def resolve_physical_disks(info, containers, get_info, seen=None):
    """Resolve APFS volumes, including Fusion containers, to ALL physical disks."""
    seen = set() if seen is None else seen
    identifier = info.get('DeviceIdentifier', '')
    if not identifier or identifier in seen:
        raise OSError('The physical backing drive could not be resolved safely.')
    seen = seen | {identifier}
    parent = info.get('ParentWholeDisk')
    if parent and parent != identifier:
        parent_info = get_info(parent)
        # An APFS physical-store partition can itself point back to the virtual
        # container. Resolve its PHYSICAL parent first to avoid a container loop.
        if (parent_info.get('Whole') and parent_info.get('VirtualOrPhysical') == 'Physical'
                and not parent_info.get('DiskImage')):
            return {disk_number(parent)}
    reference = info.get('APFSContainerReference') or info.get('ParentWholeDisk') or identifier
    match = next((c for c in containers if c.get('ContainerReference') == reference), None)
    stores = info.get('APFSPhysicalStores') or (match or {}).get('PhysicalStores')
    if stores:
        disks = set()
        for store in stores:
            device = store.get('DeviceIdentifier') if isinstance(store, dict) else store
            if not device:
                raise OSError('An APFS physical store is missing its identifier.')
            disks.update(resolve_physical_disks(get_info(device), containers, get_info, seen))
        if not disks:
            raise OSError('This APFS volume has no resolvable physical store.')
        return disks
    if parent and parent != identifier:
        return resolve_physical_disks(get_info(parent), containers, get_info, seen)
    # Do not treat virtual APFS/network/image devices as independent physical media.
    if info.get('VirtualOrPhysical') == 'Virtual' or info.get('DiskImage') or info.get('APFSContainerReference'):
        raise OSError('This volume is virtual and its physical backing is unknown.')
    if not info.get('Whole'):
        raise OSError('This volume is not a physical whole disk.')
    if str(info.get('BusProtocol', '')).lower() in ('disk image', 'file'):
        raise OSError('Disk images mounted as devices are not physical destination drives.')
    return {disk_number(identifier)}


def physical_disks_for_path(path):
    # diskutil accepts device IDs/mount points, not arbitrary subfolders on all
    # supported macOS versions. df resolves a folder to its mounted device first.
    result = subprocess.run(['/bin/df', '-P', str(existing_ancestor(path))], capture_output=True, timeout=20,
                            env={**os.environ, 'LC_ALL': 'C'})
    if result.returncode:
        raise OSError('macOS could not find the volume containing this folder.')
    device = device_from_df(result.stdout.decode('utf-8', errors='replace'))
    info = diskutil_plist('info', '-plist', device)
    try:
        containers = diskutil_plist('apfs', 'list', '-plist').get('Containers', [])
    except OSError:
        if info.get('FilesystemType') == 'apfs' or info.get('APFSContainerReference'):
            raise
        containers = []
    return resolve_physical_disks(info, containers, lambda d: diskutil_plist('info', '-plist', d))


def device_from_df(output):
    devices = re.findall(r'^(/dev/disk\d+(?:s\d+)*)(?:\s|$)', output, re.MULTILINE)
    if len(devices) != 1:
        raise OSError('Choose a local drive; this folder has no resolvable physical disk.')
    return devices[0]


def parse_drives(listing, info_for, system_disks, containers=()):
    drives = []
    for item in listing.get('AllDisksAndPartitions', []):
        identifier = item.get('DeviceIdentifier', '')
        if not re.fullmatch(r'disk\d+', identifier):
            continue
        info = info_for(identifier)
        if info.get('VirtualOrPhysical') == 'Virtual' or info.get('DiskImage'):
            continue
        number = disk_number(identifier)
        children = item.get('Partitions', [])
        mounts = [p['MountPoint'] for p in children if p.get('MountPoint')]
        formats = []
        for part in children:
            content = str(part.get('Content', ''))
            if content == 'Apple_APFS': content = 'APFS'
            elif content == 'Apple_HFS': content = 'HFS+'
            elif content in ('EFI', 'Apple_Boot', 'Apple_Free'): continue
            if content and content not in formats: formats.append(content)
        for container in containers:
            if any(disk_number(s.get('DeviceIdentifier', '')) == number for s in container.get('PhysicalStores', [])):
                for volume in container.get('Volumes', []):
                    mount = volume.get('MountPoint')
                    if mount and mount not in mounts: mounts.append(mount)
        label = info.get('MediaName') or info.get('DeviceModel') or info.get('IORegistryEntryName') or identifier
        drives.append(Drive(path='/dev/r' + identifier, label=str(label),
            size=int(info.get('TotalSize') or item.get('Size') or 0),
            formats=', '.join(formats) or info.get('FilesystemName') or 'Unrecognised / not mounted',
            number=number, mounts=mounts, system=number in system_disks,
            readonly=not bool(info.get('Writable', True))))
    return drives


def discover_drives():
    listing = diskutil_plist('list', '-plist', 'physical')
    boot = physical_disks_for_path('/')  # Fail closed if the system disks are unknown.
    try:
        containers = diskutil_plist('apfs', 'list', '-plist').get('Containers', [])
    except OSError:
        containers = []
    return parse_drives(listing, lambda d: diskutil_plist('info', '-plist', d), boot, containers)


def applescript_string(value):
    return '"' + value.replace('\\', '\\\\').replace('"', '\\"').replace('\r', '\\r').replace('\n', '\\n') + '"'


def receive_descriptor(connection, token):
    payload, ancillary, flags, _ = connection.recvmsg(512, socket.CMSG_SPACE(array.array('i').itemsize))
    descriptors = []
    for level, kind, data in ancillary:
        if level == socket.SOL_SOCKET and kind == socket.SCM_RIGHTS:
            ints = array.array('i')
            ints.frombytes(data[:len(data) - len(data) % ints.itemsize])
            descriptors.extend(ints)
    if payload != token.encode('ascii') or len(descriptors) != 1 or flags & (socket.MSG_TRUNC | socket.MSG_CTRUNC):
        for fd in descriptors: os.close(fd)
        raise OSError('The drive-access helper did not return a valid authenticated descriptor.')
    return descriptors[0]


def open_source_readonly(source, cancelled=lambda: False):
    if not re.fullmatch(r'/dev/rdisk\d+', source):
        raise ValueError('Only a selected whole raw disk can request administrator access.')
    try:
        return os.open(source, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0))
    except PermissionError:
        pass
    helper = Path(__file__).with_name('device_broker.py').resolve()
    token = secrets.token_hex(32)
    # Darwin's Unix socket path is limited to about 104 bytes. /tmp is an alias
    # for /private/tmp; the random private directory is checked by the helper.
    with tempfile.TemporaryDirectory(prefix='pr-', dir='/tmp') as private:
        os.chmod(private, 0o700)
        endpoint = str(Path(private) / 'drive.sock')
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as server:
            server.bind(endpoint)
            os.chmod(endpoint, 0o600)
            server.listen(1)
            server.settimeout(.2)
            command = shlex.join([sys.executable, '-I', '-B', str(helper), '--source', source,
                                  '--socket', endpoint, '--token', token, '--uid', str(os.getuid())])
            script = 'do shell script ' + applescript_string(command) + ' with administrator privileges'
            process = subprocess.Popen(['/usr/bin/osascript', '-e', script], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            deadline = time.monotonic() + 180
            try:
                while time.monotonic() < deadline:
                    if cancelled(): raise InterruptedError('Drive access cancelled')
                    try:
                        connection, _ = server.accept()
                        with connection:
                            connection.settimeout(10)
                            descriptor = receive_descriptor(connection, token)
                            try:
                                process.communicate(timeout=10)
                            except subprocess.TimeoutExpired:
                                process.terminate()
                            return descriptor
                    except socket.timeout:
                        if process.poll() is not None:
                            _, error = process.communicate()
                            raise PermissionError('Drive access was denied or cancelled. If needed, enable Full Disk Access for Pupster Recovery in System Settings > Privacy & Security. ' + error.decode(errors='replace')[-500:])
                raise TimeoutError('The macOS drive-access prompt timed out. Start again when ready.')
            finally:
                if process.poll() is None: process.terminate()
                try: process.communicate(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.communicate()
