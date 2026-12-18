"""Check the actual launcher executable and reopen that exact Mac bundle."""
from pathlib import Path
import hashlib
import json
import plistlib
import platform
import subprocess
import time

RELEASE = '0.7.0'
EXPECTED_APPS = {
    'pupster-assistant', 'pupster-cad', 'pupster-calculator', 'pupster-design',
    'pupster-effects', 'pupster-file-organiser', 'pupster-film', 'pupster-hq',
    'pupster-light', 'pupster-ocr', 'pupster-paint', 'pupster-pdf', 'pupster-photo',
    'pupster-pos', 'pupster-recovery', 'pupster-sheets', 'pupster-slides',
    'pupster-sound', 'pupster-stream', 'pupster-vector', 'pupster-video',
    'pupster-writer',
}
PACKAGES = ('pupster-launcher', 'pupster-launcher-core',
            'pupster-launcher-ui-egui', 'pupster-launcher-native')


def verify_binary(executable):
    """Ask the compiled launcher itself; optimisers need not retain raw string bytes."""
    executable = Path(executable).resolve()
    try:
        version = subprocess.run([str(executable), '--version'], capture_output=True,
                                 text=True, timeout=15, check=True).stdout.strip()
        # Older launchers already support --version. Never send them an unknown flag,
        # which could otherwise open their UI instead of returning diagnostics.
        if version != 'Pupster Launcher ' + RELEASE:
            raise RuntimeError('Expected Pupster Launcher ' + RELEASE + ', received '
                               + repr(version) + ': ' + str(executable))
        raw = subprocess.run([str(executable), '--pupster-info'], capture_output=True,
                             text=True, timeout=15, check=True).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise RuntimeError('The launcher diagnostic command failed: ' + str(error)) from error
    if len(raw) > 65536 or not raw.startswith('pupster-info\t1\n'):
        raise RuntimeError('The launcher did not return a supported app report.')
    apps = {}
    fields = {}
    for line in raw.splitlines()[1:]:
        parts = line.split('\t')
        if len(parts) == 3 and parts[0] == 'app' and parts[1] not in apps:
            apps[parts[1]] = parts[2]
        elif len(parts) == 2 and parts[0] in ('version', 'executable') and parts[0] not in fields:
            fields[parts[0]] = parts[1]
        else:
            raise RuntimeError('The launcher returned an invalid or duplicate report entry.')
    if fields.get('version') != RELEASE or set(apps) != EXPECTED_APPS or apps.get('pupster-hq') != 'Pupster HQ' or apps.get('pupster-assistant') != 'Pupster Assistant':
        raise RuntimeError('The launcher app report does not contain version ' + RELEASE + ' and all included Pupster apps, including HQ and Assistant.')
    if not fields.get('executable') or Path(fields['executable']).resolve() != executable:
        raise RuntimeError('The launcher report names a different executable.')
    digest = hashlib.sha256()
    with executable.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def rebuild_launcher(root, builder, targets, env, force=False):
    """Retry a stale Cargo result after cleaning only the four launcher packages."""
    root = Path(root)
    product = next(p for p in json.loads((root / 'products.json').read_text())
                   if p['id'] == 'pupster-launcher')
    cwd = root / 'sources' / product['folder']
    machine = platform.machine().lower()
    native_arch = 'aarch64' if machine in ('arm64', 'aarch64') else 'x86_64'
    for target in targets:
        executable = Path(env['CARGO_TARGET_DIR']) / target / 'release/pupster-launcher'
        build = ['cargo', '+' + builder.TOOLCHAIN, 'build', '--locked', '--release',
                 '-p', 'pupster-launcher', '--target', target]
        clean = ['cargo', '+' + builder.TOOLCHAIN, 'clean', '--release', '--target', target]
        for package in PACKAGES:
            clean.extend(['-p', package])
        foreign = not target.startswith(native_arch + '-')
        if force or foreign:
            builder.run(clean, cwd=cwd, env=env)
        builder.run(build, cwd=cwd, env=env)
        # A cross-compiled executable cannot run on this Mac. Its native half and
        # final lipo bundle are checked through the same diagnostic interface.
        if foreign:
            if not executable.is_file() or executable.stat().st_size == 0:
                raise RuntimeError('The cross-compiled launcher is missing: ' + str(executable))
            continue
        try:
            verify_binary(executable)
        except RuntimeError:
            if force:
                raise
            print('Cargo reused an old launcher. Rebuilding launcher packages only.', flush=True)
            builder.run(clean, cwd=cwd, env=env)
            builder.run(build, cwd=cwd, env=env)
            verify_binary(executable)
    return dict(product, version=RELEASE)


def verify_app(app):
    app = Path(app).resolve()
    with (app / 'Contents/Info.plist').open('rb') as stream:
        info = plistlib.load(stream)
    if info.get('CFBundleIdentifier') != 'co.nz.pupster.launcher':
        raise RuntimeError('This is not a Pupster Launcher bundle.')
    if info.get('CFBundleShortVersionString') != RELEASE:
        raise RuntimeError('This launcher bundle has not been updated to ' + RELEASE + '.')
    name = info.get('CFBundleExecutable', '')
    if not name or Path(name).name != name:
        raise RuntimeError('Invalid launcher executable name.')
    executable = app / 'Contents/MacOS' / name
    verify_binary(executable)
    suite = json.loads((app.parent / 'suite.json').read_text())
    if suite.get('launcher_version', suite.get('suite_version')) != RELEASE:
        raise RuntimeError('The suite manifest has not been updated to ' + RELEASE + '.')
    for app_id, label in [('pupster-hq', 'Pupster HQ'), ('pupster-assistant', 'Pupster Assistant')]:
        entry = suite.get('apps', {}).get(app_id, {})
        relative = Path(entry.get('path', ''))
        if relative.is_absolute() or '..' in relative.parts or not relative.parts:
            raise RuntimeError(label + ' is missing from this suite.')
        bundle = (app.parent / relative).resolve()
        try:
            bundle.relative_to(app.parent)
        except ValueError:
            raise RuntimeError(label + ' path escapes the suite.')
        if not bundle.is_dir():
            raise RuntimeError('The bundled ' + label + ' app is missing.')
    return executable.resolve()


def running_exact(executable):
    output = subprocess.check_output(['/bin/ps', '-ww', '-axo', 'pid=,comm='], text=True)
    for line in output.splitlines():
        fields = line.strip().split(None, 1)
        if len(fields) == 2 and fields[0].isdigit():
            if Path(fields[1]).resolve() == executable:
                return int(fields[0])
    return None


def open_verified(app):
    """Old builds share one instance port, even when their visible version differs."""
    app = Path(app).resolve()
    executable = verify_app(app)
    # SIGTERM affects the launcher only. Editors, HQ and user documents stay open.
    result = subprocess.run(['/usr/bin/killall', '-TERM', 'Pupster Launcher'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if result.returncode not in (0, 1):
        raise RuntimeError('The previous launcher could not be closed.')
    for _ in range(20):
        output = subprocess.check_output(['/bin/ps', '-ww', '-axo', 'pid=,comm='], text=True)
        active = any(len(parts) == 2 and Path(parts[1]).name == 'Pupster Launcher'
                     for parts in (line.strip().split(None, 1) for line in output.splitlines()))
        if not active:
            break
        time.sleep(0.25)
    else:
        raise RuntimeError('The old launcher is still running. Use Settings > Quit Pupster Launcher, then run the repair again.')
    subprocess.run(['/usr/bin/open', '-n', str(app)], check=True)
    for _ in range(40):
        pid = running_exact(executable)
        if pid is not None:
            print('VERIFIED: Pupster Launcher ' + RELEASE + ' with all included apps, including Pupster HQ and Sprocket, is running.', flush=True)
            print('Executable: ' + str(executable), flush=True)
            return pid
        time.sleep(0.25)
    raise RuntimeError('macOS accepted the open request, but the exact new launcher process was not confirmed. No successful launch is claimed.')
