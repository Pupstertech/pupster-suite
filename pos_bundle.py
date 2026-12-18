"""Compile and package the local Pupster POS macOS app using Apple system frameworks."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess

VERSION = '0.1.0'


def run(args, env=None):
    print(' '.join(str(a) for a in args), flush=True)
    subprocess.run([str(a) for a in args], env=env, check=True)


def build_pos(root, stage, targets, env, check=False):
    """No external Java server, browser, shop database or Python runtime is needed."""
    if not shutil.which('xcrun'):
        raise RuntimeError('Pupster POS needs Apple Command Line Tools on a Mac: xcode-select --install')
    source = root / 'sources' / 'pupster-pos'
    sdk = subprocess.check_output(['xcrun', '--sdk', 'macosx', '--show-sdk-path'], text=True).strip()
    output = root / 'build-cache' / 'pupster-pos'
    output.mkdir(parents=True, exist_ok=True)
    paths = []
    for target in targets:
        architecture = target.split('-')[0]
        swift_target = ('arm64' if architecture == 'aarch64' else architecture) + '-apple-macosx11.0'
        path = output / ('pupster-pos-' + architecture)
        command = ['xcrun', 'swiftc', '-sdk', sdk, '-target', swift_target,
                   '-framework', 'AppKit', '-framework', 'WebKit']
        if check:
            command += ['-typecheck', source / 'macos/PupsterPOS.swift']
        else:
            command += ['-O', source / 'macos/PupsterPOS.swift', '-o', path]
        run(command, env)
        paths.append(path)
    if check:
        return None
    destination = stage / 'Apps' / 'Pupster POS.app'
    contents = destination / 'Contents'
    resources = contents / 'Resources'
    (contents / 'MacOS').mkdir(parents=True, exist_ok=True)
    resources.mkdir(parents=True, exist_ok=True)
    executable = contents / 'MacOS' / 'Pupster POS'
    if len(paths) > 1:
        run(['lipo', '-create', '-output', executable] + paths, env)
    else:
        shutil.copy2(paths[0], executable)
    executable.chmod(0o755)
    if (resources / 'web').exists():
        shutil.rmtree(resources / 'web')
    shutil.copytree(source / 'web', resources / 'web')
    shutil.copy2(root / 'branding/pupster-pos.icns', resources / 'Pupster.icns')
    with (contents / 'Info.plist').open('wb') as handle:
        plistlib.dump(dict(CFBundleName='Pupster POS', CFBundleDisplayName='Pupster POS',
                          CFBundleExecutable='Pupster POS', CFBundleIdentifier='co.nz.pupster.pos',
                          CFBundlePackageType='APPL', CFBundleIconFile='Pupster.icns',
                          CFBundleShortVersionString=VERSION, CFBundleVersion=VERSION,
                          LSMinimumSystemVersion='11.0', NSHighResolutionCapable=True,
                          LSMultipleInstancesProhibited=True), handle)
    identity = os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY', '-')
    command = ['codesign', '--force', '--sign', identity]
    if identity != '-':
        command += ['--options', 'runtime', '--timestamp']
    run(command + [destination], env)
    run(['codesign', '--verify', '--strict', destination], env)
    licences = stage / 'Licences' / 'Pupster POS'
    licences.mkdir(parents=True, exist_ok=True)
    for name in ['NOTICE.md', 'README.md']:
        shutil.copy2(source / name, licences / name)
    return {'name': 'Pupster POS', 'version': VERSION, 'path': 'Apps/Pupster POS.app'}
