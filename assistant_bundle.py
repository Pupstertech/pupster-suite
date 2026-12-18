"""Build local Sprocket and add it to the existing native Pupster Suite.

Run on the target Mac. Existing editors, POS, HQ and user documents are reused.
The verified Node runtime comes from hq_bundle.py's existing local build cache.
"""
import argparse
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import uuid

from hq_bundle import contained, existing_suite as find_suite, node_runtime, run, sha

ASSISTANT_VERSION = '0.2.0'
SUITE_VERSION = '0.7.0'
REQUIRED_EXISTING = {'pupster-photo', 'pupster-vector', 'pupster-film', 'pupster-light', 'pupster-pdf',
                     'pupster-effects', 'pupster-design', 'pupster-writer', 'pupster-slides', 'pupster-sheets',
                     'pupster-cad', 'pupster-sound', 'pupster-ocr', 'pupster-pos', 'pupster-hq'}


def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d+\.\d+\.\d+', value):
        raise RuntimeError('The existing suite has an invalid suite_version.')
    return tuple(int(part) for part in value.split('.'))


def existing_suite(root, explicit=None):
    """Reject partial suites and downgrades before copying or replacing anything."""
    original, manifest = find_suite(root, explicit)
    if version_tuple(manifest.get('suite_version')) > version_tuple(SUITE_VERSION):
        raise RuntimeError('A newer Pupster Suite is already present. This 0.7.0 update will not downgrade it.')
    missing = REQUIRED_EXISTING - set(manifest['apps'])
    if missing:
        raise RuntimeError('This update needs the complete existing 15-app suite, including HQ. Missing: ' + ', '.join(sorted(missing)))
    for app_id in REQUIRED_EXISTING:
        entry = manifest['apps'][app_id]
        if not isinstance(entry, dict) or not isinstance(entry.get('path'), str):
            raise RuntimeError('Invalid existing app entry: ' + app_id)
        if not contained(original, entry['path']).is_dir():
            raise RuntimeError('An existing app is missing: ' + app_id + '. Restore your complete suite before updating.')
    return original, manifest


def check_assistant(root, node=None):
    root = Path(root)
    if node is None:
        if platform.system() != 'Darwin':
            raise RuntimeError('Run the native update on a Mac, or pass a local Node runtime when testing.')
        architecture = 'arm64' if platform.machine().lower() in ('arm64', 'aarch64') else 'x64'
        node = node_runtime(root, architecture)
    print('Checking Sprocket with disposable local chat storage. Existing chats are not touched.', flush=True)
    tests = sorted((root / 'sources/pupster-assistant/tests').glob('*.test.mjs'))
    if not tests:
        raise RuntimeError('Sprocket test files are missing. Extract the complete update again.')
    run([node, '--test'] + tests, cwd=root / 'sources/pupster-assistant')
    return Path(node)


def build_assistant(root, stage, targets, env, check=False, verified=False):
    root, stage = Path(root), Path(stage)
    source = root / 'sources/pupster-assistant'
    wrapper = root / 'sources/pupster-assistant-macos'
    if not shutil.which('xcrun'):
        raise RuntimeError('Install Apple Command Line Tools first: xcode-select --install')
    runtimes = {}
    for target in targets:
        architecture = 'arm64' if target.startswith('aarch64') else 'x64'
        runtimes[architecture] = node_runtime(root, architecture)
    if not verified:
        architecture = 'arm64' if platform.machine().lower() in ('arm64', 'aarch64') else 'x64'
        check_assistant(root, runtimes.get(architecture) or node_runtime(root, architecture))
    sdk = subprocess.check_output(['xcrun', '--sdk', 'macosx', '--show-sdk-path'], text=True).strip()
    output = root / 'build-cache/pupster-assistant'
    output.mkdir(parents=True, exist_ok=True)
    binaries = []
    for target in targets:
        architecture = 'arm64' if target.startswith('aarch64') else 'x86_64'
        binary = output / ('assistant-' + architecture)
        command = ['xcrun', 'swiftc', '-sdk', sdk, '-target', architecture + '-apple-macosx11.3',
                   '-framework', 'AppKit', '-framework', 'WebKit']
        command += ['-typecheck', wrapper / 'PupsterAssistant.swift'] if check else [
            '-O', wrapper / 'PupsterAssistant.swift', '-o', binary]
        run(command, env=env)
        binaries.append(binary)
    if check:
        return None
    app = stage / 'Apps/Pupster Assistant.app'
    if app.exists():
        shutil.rmtree(app)  # Only this staged app, never installed chat storage.
    contents = app / 'Contents'
    resources, macos = contents / 'Resources', contents / 'MacOS'
    resources.mkdir(parents=True)
    macos.mkdir()
    executable = macos / 'Pupster Assistant'
    if len(binaries) > 1:
        run(['lipo', '-create', '-output', executable] + binaries, env=env)
    else:
        shutil.copy2(binaries[0], executable)
    executable.chmod(0o755)
    # No generated chats, credentials or developer caches belong in the app.
    shutil.copytree(source, resources / 'Assistant', ignore=shutil.ignore_patterns(
        '.env', '.git', '.openai', 'node_modules', 'dist', 'data', 'chats', '*.log',
        '*.sqlite*', '*.tmp', '__pycache__', '.DS_Store'))
    identity = os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY', '-')
    notices = stage / 'Licences/Pupster Assistant'
    notices.mkdir(parents=True, exist_ok=True)
    for architecture, node in runtimes.items():
        destination = resources / 'runtime' / architecture / 'node'
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(node, destination)
        destination.chmod(0o755)
        command = ['codesign', '--force', '--sign', identity]
        if identity != '-':
            command += ['--options', 'runtime', '--timestamp', '--entitlements', wrapper / 'Node.entitlements.plist']
        run(command + [destination], env=env)
        shutil.copy2(node.parent / 'LICENSE', notices / 'Node-LICENSE.txt')
    shutil.copy2(root / 'branding/pupster-assistant.icns', resources / 'Pupster.icns')
    info = dict(CFBundleName='Pupster Assistant', CFBundleDisplayName='Pupster Assistant',
                CFBundleExecutable='Pupster Assistant', CFBundleIdentifier='co.nz.pupster.assistant',
                CFBundlePackageType='APPL', CFBundleIconFile='Pupster.icns',
                CFBundleShortVersionString=ASSISTANT_VERSION, CFBundleVersion=ASSISTANT_VERSION,
                LSMinimumSystemVersion='11.3', NSHighResolutionCapable=True,
                LSMultipleInstancesProhibited=True, PupsterWorkspaceMode='local')
    info['NSAppTransportSecurity'] = {'NSAllowsLocalNetworking': True,
        'NSExceptionDomains': {'127.0.0.1': {'NSExceptionAllowsInsecureHTTPLoads': True}}}
    with (contents / 'Info.plist').open('wb') as stream:
        plistlib.dump(info, stream)
    for name in ['README.md', 'LICENSE', 'VERIFICATION.md']:
        if (source / name).is_file():
            shutil.copy2(source / name, notices / name)
    command = ['codesign', '--force', '--sign', identity]
    if identity != '-':
        command += ['--options', 'runtime', '--timestamp']
    run(command + [app], env=env)
    run(['codesign', '--verify', '--deep', '--strict', app], env=env)
    return {'name': 'Pupster Assistant', 'version': ASSISTANT_VERSION,
            'path': 'Apps/Pupster Assistant.app'}


def update_assistant_suite(root, universal=False):
    root = Path(root).resolve()
    if platform.system() != 'Darwin':
        raise RuntimeError('Build this native Pupster Assistant update on your Mac.')
    release = platform.mac_ver()[0]
    if release and tuple(int(part) for part in release.split('.')[:2]) < (11, 3):
        raise RuntimeError('Pupster Assistant requires macOS 11.3 or newer.')
    original, manifest = existing_suite(root, os.environ.get('PUPSTER_SUITE_EXISTING'))
    # The test gate completes before the existing suite is staged or replaced.
    check_assistant(root)
    import build as builder
    from launcher_verify import rebuild_launcher, verify_app
    builder.preflight('macos', 'pupster-launcher')
    machine = platform.machine().lower()
    host = 'aarch64' if machine in ('arm64', 'aarch64') else 'x86_64'
    targets = ['aarch64-apple-darwin', 'x86_64-apple-darwin'] if universal else [host + '-apple-darwin']
    for target in targets:
        run(['rustup', 'target', 'add', '--toolchain', builder.TOOLCHAIN, target])
    env = os.environ.copy()
    env.update(CARGO_TARGET_DIR=str(root / 'build-cache'), CARGO_PROFILE_RELEASE_DEBUG='0',
               CARGO_PROFILE_RELEASE_STRIP='symbols', CARGO_INCREMENTAL='0',
               GIT_TERMINAL_PROMPT='0', MACOSX_DEPLOYMENT_TARGET='11.3')
    env.setdefault('CARGO_BUILD_JOBS', str(min(os.cpu_count() or 2, 4)))
    builder.font_input(env)
    product = rebuild_launcher(root, builder, targets, env)
    dist = root / 'dist'
    dist.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='assistant-assembly-', dir=dist) as temporary:
        assembly = Path(temporary) / 'Pupster Suite'
        run(['ditto', original, assembly])
        builder.mac_bundle(product, targets, env, assembly)
        builder.notices(product, assembly)
        builder.dependency_notices(product, assembly, env)
        manifest['apps']['pupster-assistant'] = build_assistant(root, assembly, targets, env, verified=True)
        manifest['suite_version'] = SUITE_VERSION
        (assembly / 'suite.json').write_text(json.dumps(manifest, indent=2) + '\n')
        verify_app(assembly / 'Pupster Launcher.app')
        sums = [sha(path) + '  ' + path.relative_to(assembly).as_posix()
                for path in sorted(assembly.rglob('*')) if path.is_file() and path.name != 'SHA256SUMS.txt']
        (assembly / 'SHA256SUMS.txt').write_text('\n'.join(sums) + '\n')
        stage = dist / 'pupster-v0.7-macos/Pupster Suite'
        stage.parent.mkdir(parents=True, exist_ok=True)
        if stage.exists():
            backup = stage.with_name('Pupster Suite-backup-' + uuid.uuid4().hex[:12])
            stage.rename(backup)
            print('Previous 0.6 build preserved:', backup, flush=True)
        assembly.rename(stage)
    output = dist / ('Pupster-Suite-' + SUITE_VERSION + '-macos-' + ('universal' if universal else machine) + '.dmg')
    with tempfile.TemporaryDirectory(prefix='assistant-dmg-', dir=dist) as temporary:
        content = Path(temporary)
        (content / 'Applications').symlink_to('/Applications')
        run(['ditto', stage, content / 'Pupster Suite'])
        run(['hdiutil', 'create', '-ov', '-volname', 'Pupster Suite', '-srcfolder', content,
             '-format', 'UDZO', output])
    profile = os.environ.get('PUPSTER_NOTARY_PROFILE')
    if profile:
        run(['xcrun', 'notarytool', 'submit', output, '--keychain-profile', profile, '--wait'])
        run(['xcrun', 'stapler', 'staple', output])
    print('Preserved your 15 existing apps and added Sprocket:', stage, flush=True)
    print('Created:', output, flush=True)
    if not profile:
        print('This local build is ad-hoc signed. It is not Apple-notarised for public distribution.', flush=True)
    return stage, output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify', action='store_true')
    parser.add_argument('--universal', action='store_true')
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    if args.verify:
        check_assistant(root)
    else:
        stage, image = update_assistant_suite(root, args.universal)
        from launcher_verify import open_verified
        open_verified(stage / 'Pupster Launcher.app')
        subprocess.run(['/usr/bin/open', '-R', str(image)], check=False)


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, ValueError, subprocess.CalledProcessError) as error:
        print('Pupster Assistant build stopped: ' + str(error), file=sys.stderr)
        sys.exit(1)
