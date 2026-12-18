"""Elevated macOS helper: open one raw drive READ ONLY and pass the descriptor.

No recovery output, repair operations, shell execution or persistent services.
Invoked by the normal app through macOS's own administrator dialog.
"""
import argparse
import array
import os
from pathlib import Path
import re
import socket
import stat
import sys


def validate_endpoint(endpoint, uid):
    path = Path(endpoint)
    parent = path.parent
    metadata = parent.lstat()
    entry = path.lstat()
    if not path.is_absolute() or parent.is_symlink() or path.is_symlink():
        raise ValueError('Invalid helper endpoint')
    if parent.parent.resolve() != Path('/tmp').resolve() or not parent.name.startswith('pr-'):
        raise ValueError('Helper endpoint must be in its private temporary directory')
    if metadata.st_uid != uid or stat.S_IMODE(metadata.st_mode) != 0o700:
        raise ValueError('Helper directory ownership or permissions are invalid')
    if not stat.S_ISSOCK(entry.st_mode) or entry.st_uid != uid or stat.S_IMODE(entry.st_mode) != 0o600:
        raise ValueError('Helper socket ownership or permissions are invalid')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', required=True)
    parser.add_argument('--socket', required=True)
    parser.add_argument('--token', required=True)
    parser.add_argument('--uid', type=int, required=True)
    args = parser.parse_args()
    if sys.platform != 'darwin' or os.geteuid() != 0:
        raise PermissionError('This helper requires macOS administrator authorisation.')
    if args.uid <= 0 or not re.fullmatch(r'/dev/rdisk\d+', args.source) or not re.fullmatch(r'[0-9a-f]{64}', args.token):
        raise ValueError('Invalid drive-access request')
    validate_endpoint(args.socket, args.uid)
    descriptor = os.open(args.source, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0))
    try:
        if not stat.S_ISCHR(os.fstat(descriptor).st_mode):
            raise ValueError('The source is not a raw character device')
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as connection:
            connection.settimeout(10)
            connection.connect(args.socket)
            connection.sendmsg([args.token.encode('ascii')],
                [(socket.SOL_SOCKET, socket.SCM_RIGHTS, array.array('i', [descriptor]))])
    finally:
        os.close(descriptor)


if __name__ == '__main__':
    main()
