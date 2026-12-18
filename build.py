#!/usr/bin/env python3
"""Build the native Pupster apps, then create one suite package.

Requires Python 3.8+, Rust 1.95.0, and the native C/C++ build tools for
the host OS. There is no download of upstream application installers.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parent
TOOLCHAIN = '1.95.0'

def run(args, cwd=None, env=None):
    print(' '.join(str(a) for a in args), flush=True)
    subprocess.run([str(a) for a in args], cwd=cwd, env=env, check=True)

def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''):
            digest.update(part)
    return digest.hexdigest()

def preflight(system, only):
    if not shutil.which('cargo') or not shutil.which('rustup'):
        raise RuntimeError('Install Rust from https://rustup.rs/ first, then restart Terminal or PowerShell.')
    if not shutil.which('cmake'):
        raise RuntimeError('Install CMake from https://cmake.org/download/ and make it available on PATH. The PDF app needs it for a dependency build.')
    if not shutil.which('git'):
        raise RuntimeError('Install Git from https://git-scm.com/downloads/ first. The suite uses a pinned, openly licensed font collection.')
    if system == 'macos' and not shutil.which('xcrun'):
        raise RuntimeError('Install Apple Command Line Tools with: xcode-select --install')
    if system == 'windows' and not shutil.which('cl'):
        raise RuntimeError('Run this from Developer PowerShell for Visual Studio. Install the Desktop development with C++ workload and Windows SDK first.')
    # Builds can be large; no files outside the kit build directory are removed.
    free = shutil.disk_usage(ROOT).free
    if free < (8 if only else 35) * 1024**3:
        raise RuntimeError('Free at least {} GB of disk space before building.'.format(8 if only else 35))
    run(['rustup', 'toolchain', 'install', TOOLCHAIN, '--profile', 'minimal'])

def font_input(env):
    """Fetch the exact font input used by this source package."""
    config = json.loads((ROOT / 'Licences/Original-source/build-inputs.json').read_text())['fonts']
    fonts = ROOT / 'build-inputs' / 'pupster-fonts'
    fonts.parent.mkdir(parents=True, exist_ok=True)
    if not fonts.exists():
        run(['git', 'clone', '--no-checkout', '--filter=blob:none', config['repository'], fonts], env=env)
    run(['git', '-C', fonts, 'fetch', '--depth', '1', 'origin', config['revision']], env=env)
    run(['git', '-C', fonts, 'checkout', '--detach', config['revision']], env=env)
    env['PUPSTER_FONTS_DIR'] = str(fonts.resolve())
    return fonts

def stage_ocr_models(product, destination, env):
    if product['id'] != 'pupster-pdf':
        return
    destination.mkdir(parents=True, exist_ok=True)
    run(['cargo', '+' + TOOLCHAIN, 'xtask', 'models', destination.resolve()],
        cwd=ROOT / 'sources' / product['folder'], env=env)
    if not (destination / 'ATTRIBUTION.txt').is_file() or not list(destination.glob('*.LICENCE.txt')):
        raise RuntimeError('PDF text-recognition models did not finish downloading. Run the build again.')

def compatible_extensions(values):
    return [values] if isinstance(values, str) else list(values)

def mac_bundle(product, targets, env, destination):
    name, binary = product['name'], product['id']
    if binary == 'pupster-launcher':
        from launcher_verify import RELEASE
        product = dict(product, version=RELEASE)
    app = destination / (name + '.app')
    contents = app / 'Contents'
    (contents / 'MacOS').mkdir(parents=True, exist_ok=True)
    resources = contents / 'Resources'
    resources.mkdir(parents=True, exist_ok=True)
    executable = contents / 'MacOS' / name
    paths = [Path(env['CARGO_TARGET_DIR']) / target / 'release' / binary for target in targets]
    if len(paths) == 2:
        run(['lipo', '-create', '-output', executable] + paths)
    else:
        shutil.copy2(paths[0], executable)
    executable.chmod(0o755)
    if binary == 'pupster-launcher':
        from launcher_verify import verify_binary
        verify_binary(executable)
    source = ROOT / 'sources' / product['folder']
    shutil.copy2(source / 'assets/app-icon' / (binary + '.icns'), resources / 'Pupster.icns')
    plist = dict(CFBundleName=name, CFBundleDisplayName=name, CFBundleExecutable=name,
                 CFBundleIconFile='Pupster.icns', CFBundleIdentifier=('co.nz.pupster.launcher' if binary == 'pupster-launcher' else 'co.nz.pupster.' + binary.replace('pupster-', '', 1)),
                 CFBundlePackageType='APPL', CFBundleShortVersionString=product['version'],
                 CFBundleVersion=product['version'], LSMinimumSystemVersion='11.0',
                 NSHighResolutionCapable=True)
    # Retain original document associations and runtime permissions while
    # replacing the app identity; the template never becomes executable code.
    template = source / 'packaging/macos/Info.plist.in'
    if template.exists():
        text = template.read_text().replace('@VERSION@', product['version']).replace('@SHORT_VERSION@', product['version']).replace('@BUILD_SHA@', product['revision'])
        original = plistlib.loads(text.encode())
        # Preserve all original runtime and document settings, overriding only
        # the distribution identity and version fields above.
        original.update(plist)
        plist = original
    for declaration in plist.get('UTExportedTypeDeclarations', []) + plist.get('UTImportedTypeDeclarations', []):
        tags = declaration.get('UTTypeTagSpecification', {})
        if 'public.filename-extension' in tags:
            tags['public.filename-extension'] = compatible_extensions(tags['public.filename-extension'])
    for document_type in plist.get('CFBundleDocumentTypes', []):
        if isinstance(document_type, dict) and 'CFBundleTypeExtensions' in document_type:
            document_type['CFBundleTypeExtensions'] = compatible_extensions(document_type['CFBundleTypeExtensions'])
        if isinstance(document_type, dict) and 'CFBundleTypeIconFile' in document_type:
            document_type['CFBundleTypeIconFile'] = 'Pupster.icns'
    with (contents / 'Info.plist').open('wb') as f:
        plistlib.dump(plist, f)
    # Runtime OCR resources must be present before signing the app bundle.
    stage_ocr_models(product, resources / 'models', env)
    identity = os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY', '-')
    args = ['codesign', '--force', '--sign', identity]
    entitlements = source / 'packaging/macos/entitlements.plist'
    if entitlements.exists():
        # Retain the original app's permissions for audio, plug-ins and JIT.
        args += ['--entitlements', entitlements]
    if identity != '-':
        args += ['--options', 'runtime', '--timestamp']
    run(args + [app])
    run(['codesign', '--verify', '--strict', app])
    return app.name

def notices(product, destination):
    source = ROOT / 'sources' / product['folder']
    target = destination / 'Licences' / product['name']
    target.mkdir(parents=True, exist_ok=True)
    for pattern in ['LICENSE*', 'NOTICE*', 'ATTRIBUTION*', 'ASSETS.md']:
        for path in source.glob(pattern):
            if path.is_file():
                shutil.copy2(path, target / path.name)
    # Include bundled font and asset licences with their directory context.
    for path in (source / 'assets').rglob('*'):
        if path.is_file() and any(x in path.name.upper() for x in ['OFL', 'LICENSE', 'NOTICE']):
            copy = target / 'assets' / path.relative_to(source / 'assets')
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, copy)

def dependency_notices(product, destination, env):
    """Retain the actual dependency licence texts resolved by Cargo."""
    source = ROOT / 'sources' / product['folder']
    for dependency in (ROOT / 'vendor').glob('pupster-*'):
        if not dependency.is_dir():
            continue
        target = destination / 'Licences' / 'Shared libraries' / dependency.name
        target.mkdir(parents=True, exist_ok=True)
        for pattern in ['LICENSE*', 'LICENCE*', 'NOTICE*']:
            for notice in dependency.glob(pattern):
                if notice.is_file():
                    shutil.copy2(notice, target / notice.name)
    font_directory = env.get('PUPSTER_FONTS_DIR')
    if font_directory:
        target = destination / 'Licences' / 'Fonts'
        target.mkdir(parents=True, exist_ok=True)
        for path in Path(font_directory).glob('fonts/*/OFL.txt'):
            shutil.copy2(path, target / ('OFL-' + path.parent.name + '.txt'))
    result = subprocess.run(['cargo', '+' + TOOLCHAIN, 'metadata', '--locked', '--format-version', '1'],
                            cwd=source, env=env, check=True, capture_output=True, text=True)
    metadata = json.loads(result.stdout)
    for package in metadata.get('packages', []):
        if not package.get('source'):
            continue
        directory = Path(package['manifest_path']).parent
        target = destination / 'Licences' / 'Dependencies' / (package['name'] + '-' + package['version'])
        target.mkdir(parents=True, exist_ok=True)
        (target / 'SOURCE.txt').write_text('Name: ' + package['name'] + '\nVersion: ' + package['version'] +
                                         '\nSource: ' + str(package.get('source', '')) +
                                         '\nDeclared licence: ' + str(package.get('license', '')) + '\n')
        for pattern in ['LICENSE*', 'LICENCE*', 'COPYING*', 'NOTICE*']:
            for path in directory.glob(pattern):
                if path.is_file():
                    shutil.copy2(path, target / path.name)
        licence_file = package.get('license_file')
        if licence_file:
            path = Path(licence_file)
            if not path.is_absolute():
                path = directory / path
            if path.is_file():
                shutil.copy2(path, target / path.name)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--universal', action='store_true', help='Mac only: compile Intel and Apple silicon into one DMG')
    parser.add_argument('--only', help='Build one machine ID for development, e.g. pupster-launcher')
    parser.add_argument('--check', action='store_true', help='Check all selected source crates without making installers')
    parser.add_argument('--skip-preflight', action='store_true', help='Developer use after prerequisites were verified')
    parser.add_argument('--update-hq', action='store_true', help='Update HQ in an existing Mac suite; rebuild only the launcher and HQ')
    parser.add_argument('--update-assistant', action='store_true', help='Add Sprocket to an existing complete Mac suite; rebuild only the launcher and Assistant')
    args = parser.parse_args()
    if args.update_hq:
        if args.update_assistant:
            raise RuntimeError('Choose either --update-hq or --update-assistant.')
        from hq_bundle import update_hq_suite
        update_hq_suite(ROOT, args.universal)
        return
    if args.update_assistant:
        if args.only or args.check:
            raise RuntimeError('--update-assistant cannot be combined with --only or --check. Use assistant_bundle.py --verify to run the Sprocket tests.')
        from assistant_bundle import update_assistant_suite
        update_assistant_suite(ROOT, args.universal)
        return
    system = {'Darwin': 'macos', 'Windows': 'windows', 'Linux': 'linux'}.get(platform.system())
    if not system:
        raise RuntimeError('This builder supports macOS, Windows and Linux.')
    if args.universal and system != 'macos':
        raise RuntimeError('--universal requires a Mac.')
    products = json.loads((ROOT / 'products.json').read_text())
    pos_selected = not args.only or args.only == 'pupster-pos'
    hq_selected = not args.only or args.only == 'pupster-hq'
    assistant_selected = not args.only or args.only == 'pupster-assistant'
    if args.only:
        products = [p for p in products if p['id'] == args.only]
        if not products and not pos_selected and not hq_selected and not assistant_selected:
            raise RuntimeError('Unknown app ID. Use an ID from products.json.')
    if assistant_selected and system != 'macos':
        raise RuntimeError('Pupster Assistant is packaged as a local native macOS app in this suite. Build it on a Mac.')
    if pos_selected and system != 'macos':
        raise RuntimeError('Pupster POS is packaged for macOS in this suite. Its portable browser source is in sources/pupster-pos/web.')
    # OCR is a required part of the complete Mac suite, never a launcher link.
    ocr_input = None
    if not args.only and not args.check:
        if system != 'macos':
            raise RuntimeError('This complete suite includes a macOS OCR app. A native Windows/Linux OCR build is required for a complete package on this platform.')
        from ocr_bundle import prepare_ocr
        ocr_input = prepare_ocr(ROOT)
    if not args.skip_preflight and products:
        preflight(system, args.only)
    machine = platform.machine().lower()
    if system == 'macos':
        targets = ['aarch64-apple-darwin', 'x86_64-apple-darwin'] if args.universal else [('aarch64' if machine in ['arm64', 'aarch64'] else 'x86_64') + '-apple-darwin']
    elif system == 'windows':
        targets = [('aarch64' if machine in ['arm64', 'aarch64'] else 'x86_64') + '-pc-windows-msvc']
    else:
        targets = [('aarch64' if machine in ['arm64', 'aarch64'] else 'x86_64') + '-unknown-linux-gnu']
    if not args.skip_preflight and products:
        for target in targets:
            run(['rustup', 'target', 'add', '--toolchain', TOOLCHAIN, target])
    env = os.environ.copy()
    env['CARGO_TARGET_DIR'] = str(ROOT / 'build-cache')
    env['CARGO_PROFILE_RELEASE_DEBUG'] = '0'
    env['CARGO_PROFILE_RELEASE_STRIP'] = 'symbols'
    env['CARGO_INCREMENTAL'] = '0'
    env['GIT_TERMINAL_PROMPT'] = '0'
    env.setdefault('CARGO_BUILD_JOBS', str(min(os.cpu_count() or 2, 4)))
    if system == 'macos':
        env['MACOSX_DEPLOYMENT_TARGET'] = '11.0'
    if system == 'windows':
        # Ship a portable suite without depending on the builder's VC runtime.
        env['RUSTFLAGS'] = (env.get('RUSTFLAGS', '') + ' -C target-feature=+crt-static').strip()
    # Official builds embed these fonts as well; keep multilingual text support.
    if products:
        font_input(env)
    stage = ROOT / 'dist' / ('pupster-v0.7-' + system) / 'Pupster Suite'
    if not args.check:
        stage.mkdir(parents=True, exist_ok=True)
    if not args.only and not args.check:
        (stage / 'DEVELOPMENT-BUILD.txt').unlink(missing_ok=True)
    suite = {'brand': 'Pupster', 'suite_version': '0.7.0', 'apps': {}}
    if assistant_selected:
        from assistant_bundle import build_assistant
        assistant_entry = build_assistant(ROOT, stage, targets, env, check=args.check)
        if assistant_entry:
            suite['apps']['pupster-assistant'] = assistant_entry
    if hq_selected:
        from hq_bundle import build_hq
        hq_entry = build_hq(ROOT, stage, targets, env, check=args.check)
        if hq_entry:
            suite['apps']['pupster-hq'] = hq_entry
    if pos_selected:
        from pos_bundle import build_pos
        pos_entry = build_pos(ROOT, stage, targets, env, check=args.check)
        if pos_entry:
            suite['apps']['pupster-pos'] = pos_entry
    for product in products:
        source = ROOT / 'sources' / product['folder']
        for target in targets:
            run(['cargo', '+' + TOOLCHAIN, 'check' if args.check else 'build', '--locked', '--release', '-p', product['id'], '--target', target], cwd=source, env=env)
        if args.check:
            continue
        if system == 'macos':
            app_destination = stage if product['id'] == 'pupster-launcher' else stage / 'Apps'
            relative = mac_bundle(product, targets, env, app_destination)
            if product['id'] != 'pupster-launcher':
                relative = 'Apps/' + relative
        else:
            filename = product['id'] + ('.exe' if system == 'windows' else '')
            app_folder = stage if product['id'] == 'pupster-launcher' else stage / 'Apps' / product['name']
            app_folder.mkdir(parents=True, exist_ok=True)
            filename = 'Pupster Launcher.exe' if system == 'windows' and product['id'] == 'pupster-launcher' else filename
            executable = app_folder / filename
            built = Path(env['CARGO_TARGET_DIR']) / targets[0] / 'release' / (product['id'] + ('.exe' if system == 'windows' else ''))
            shutil.copy2(built, executable)
            executable.chmod(0o755)
            stage_ocr_models(product, app_folder / 'models', env)
            relative = executable.relative_to(stage).as_posix()
        if product['id'] != 'pupster-launcher':
            suite['apps'][product['id']] = {'path': relative, 'version': product['version'], 'name': product['name']}
        notices(product, stage)
        dependency_notices(product, stage, env)
    if args.check:
        print('Source checks completed. No installer was created.')
        return
    if args.only:
        # Never call a single-app developer build a complete suite.
        (stage / 'DEVELOPMENT-BUILD.txt').write_text('Only ' + args.only + ' was built. This is not the complete Pupster Suite.\n')
    if ocr_input:
        from ocr_bundle import stage_ocr
        suite['apps']['pupster-ocr'] = stage_ocr(ROOT, ocr_input[0], ocr_input[1], stage,
                                              os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY', '-'))
        (stage / 'Licences' / 'Pupster OCR').mkdir(parents=True, exist_ok=True)
        (stage / 'Licences' / 'Pupster OCR' / 'PROVENANCE.txt').write_text(
            'Existing Pupster OCR application imported locally by its owner. Original bundle resources and notices retained. No user OCR documents are distributed.\n')
    # PUPSTER VIDEO ADDON: reuse the tested native video bundle.
    if system == 'macos' and not args.only:
        from video_bundle import stage_video
        suite['apps']['pupster-video'] = stage_video(ROOT, stage)
    (stage / 'suite.json').write_text(json.dumps(suite, indent=2))
    (stage / 'READ-ME.txt').write_text('Pupster Suite\n\nOpen Pupster Launcher to use the included apps. Keep this folder together. Support: https://www.pupster.co.nz/contact\n\nUpdates are supplied as a new Pupster Suite package. Upstream installers are never downloaded by this launcher. See Licences for original open-source credits.\n')
    sums = []
    for f in sorted(stage.rglob('*')):
        if f.is_file() and f.name != 'SHA256SUMS.txt':
            sums.append(sha256(f) + '  ' + f.relative_to(stage).as_posix())
    (stage / 'SHA256SUMS.txt').write_text('\n'.join(sums) + '\n')
    if args.only:
        print('Developer build:', stage)
        return
    output = ROOT / 'dist' / ('Pupster-Suite-0.7.0-' + system + ('-universal' if args.universal else '-' + machine))
    if system == 'macos':
        # A drag-to-Applications installer keeps all sixteen apps in one folder.
        dmgstage = ROOT / 'dist' / 'dmg-content-v0.7'
        dmgstage.mkdir(exist_ok=True)
        link = dmgstage / 'Applications'
        if not link.exists():
            link.symlink_to('/Applications')
        # ditto preserves signed bundles, executable bits and extended attributes.
        run(['ditto', stage, dmgstage / 'Pupster Suite'])
        dmg = Path(str(output) + '.dmg')
        run(['hdiutil', 'create', '-ov', '-volname', 'Pupster Suite', '-srcfolder', dmgstage, '-format', 'UDZO', dmg])
        profile = os.environ.get('PUPSTER_NOTARY_PROFILE')
        if profile:
            run(['xcrun', 'notarytool', 'submit', dmg, '--keychain-profile', profile, '--wait'])
            run(['xcrun', 'stapler', 'staple', dmg])
        print('Created:', dmg)
        if os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY', '-') == '-':
            print('This local build is ad-hoc signed, not Apple-notarised for public distribution.')
    else:
        archive = Path(str(output) + '.zip')
        with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
            for f in sorted(stage.rglob('*')):
                if f.is_file():
                    z.write(f, 'Pupster Suite/' + f.relative_to(stage).as_posix())
        print('Created:', archive)

if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, ValueError, subprocess.CalledProcessError) as e:
        print('\nBuild stopped:', str(e), file=sys.stderr)
        print('Earlier completed builds stay in build-cache and dist. Fix the reported problem and run the same command again.', file=sys.stderr)
        sys.exit(1)
