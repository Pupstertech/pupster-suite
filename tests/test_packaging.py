"""Exercise the update and packaging contracts without requiring a real Mac."""
import importlib.util
import json
import re
from pathlib import Path
import plistlib
import shutil
import sys
import tempfile
import types
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import assistant_bundle as package
import launcher_verify as verify

update_file = ROOT / 'update-kit/apply_update.py'
if not update_file.is_file():
    update_file = ROOT.parent / 'apply_update.py'
update = None
if update_file.is_file():
    spec = importlib.util.spec_from_file_location('sprocket_update', update_file)
    update = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(update)

APPS = {key: 'Pupster ' + key for key in package.REQUIRED_EXISTING}
APPS.update({'pupster-hq': 'Pupster HQ', 'pupster-assistant': 'Pupster Assistant'})


def fake_launcher(path, version='0.7.0', apps=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text('''#!/usr/bin/env python3
import sys
from pathlib import Path
version = VERSION
apps = APPS
if sys.argv[1:] == ['--version']:
    print('Pupster Launcher ' + version)
elif sys.argv[1:] == ['--pupster-info']:
    print('pupster-info\\t1')
    print('version\\t' + version)
    print('executable\\t' + str(Path(sys.argv[0]).resolve()))
    for key, label in apps.items():
        print('app\\t' + key + '\\t' + label)
else:
    sys.exit(2)
'''.replace('VERSION', repr(version)).replace('APPS', repr(APPS if apps is None else apps)))
    path.chmod(0o755)
    return path


def complete_suite(root, version='0.5.1'):
    suite = root / 'dist/pupster-v0.5-macos/Pupster Suite'
    (suite / 'Pupster Launcher.app/Contents/MacOS').mkdir(parents=True)
    (suite / 'Pupster Launcher.app/Contents/MacOS/Pupster Launcher').write_bytes(b'original launcher')
    entries = {}
    for key in package.REQUIRED_EXISTING:
        folder = suite / ('Apps/' + key + '.app')
        folder.mkdir(parents=True)
        (folder / 'preserved.txt').write_text(key)
        entries[key] = {'path': folder.relative_to(suite).as_posix(), 'version': '1.0.0', 'name': key}
    manifest = {'suite_version': version, 'brand': 'Pupster', 'apps': entries}
    (suite / 'suite.json').write_text(json.dumps(manifest))
    return suite, manifest


class SuiteChecks(unittest.TestCase):
    def test_catalog_and_lock_preserve_all_apps_and_append_sprocket(self):
        source = ROOT / 'sources/pupster-launcher'
        catalog = (source / 'crates/core/src/catalog.rs').read_text()
        self.assertIn('pub const SUITE: [PupsterApp; 16]', catalog)
        self.assertIn('PUPSTER_VERSION: &str = "0.7.0"', catalog)
        self.assertEqual(len(re.findall(r'app\(\s*"pupster-assistant",\s*"Pupster Assistant"', catalog)), 1)
        self.assertIn('Sprocket, your local help companion', catalog)
        self.assertIn('"pupster-assistant" =>', (source / 'crates/ui-egui/src/icons.rs').read_text())
        self.assertIn('version = "0.7.0"', (source / 'Cargo.toml').read_text())
        lock = (source / 'Cargo.lock').read_text()
        for name in verify.PACKAGES:
            self.assertIn('name = "' + name + '"\nversion = "0.7.0"', lock)

    def test_verifier_checks_actual_executable_all16_and_rejects_stale(self):
        with tempfile.TemporaryDirectory() as folder:
            binary = fake_launcher(Path(folder) / 'launcher')
            self.assertEqual(len(verify.verify_binary(binary)), 64)
            fake_launcher(binary, version='0.5.1')
            with self.assertRaisesRegex(RuntimeError, 'Expected Pupster Launcher'):
                verify.verify_binary(binary)
            apps = dict(APPS)
            apps.pop('pupster-assistant')
            fake_launcher(binary, apps=apps)
            with self.assertRaisesRegex(RuntimeError, 'all 16'):
                verify.verify_binary(binary)

    def test_complete_suite_required_and_newer_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            suite, manifest = complete_suite(root)
            self.assertEqual(package.existing_suite(root, str(suite))[0], suite)
            (suite / 'Apps/pupster-pos.app/preserved.txt').unlink()
            (suite / 'Apps/pupster-pos.app').rmdir()
            with self.assertRaisesRegex(RuntimeError, 'existing app is missing'):
                package.existing_suite(root, str(suite))
            (suite / 'Apps/pupster-pos.app').mkdir()
            manifest['suite_version'] = '0.8.0'
            (suite / 'suite.json').write_text(json.dumps(manifest))
            with self.assertRaisesRegex(RuntimeError, 'will not downgrade'):
                package.existing_suite(root, str(suite))

    def test_suite_check_happens_before_tests_or_compilation(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(package.platform, 'system', return_value='Darwin'), mock.patch.object(package.platform, 'mac_ver', return_value=('12.7.6', (), '')), mock.patch.object(package, 'check_assistant') as test_gate:
            with self.assertRaisesRegex(RuntimeError, 'existing built'):
                package.update_assistant_suite(Path(folder))
            test_gate.assert_not_called()

    def test_test_failure_stops_before_building_or_staging(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            suite, _ = complete_suite(root)
            with mock.patch.dict(package.os.environ, {'PUPSTER_SUITE_EXISTING': str(suite)}), mock.patch.object(package.platform, 'system', return_value='Darwin'), mock.patch.object(package.platform, 'mac_ver', return_value=('12.7.6', (), '')), mock.patch.object(package, 'check_assistant', side_effect=RuntimeError('chat checks failed')), mock.patch.object(package, 'run') as command:
                with self.assertRaisesRegex(RuntimeError, 'chat checks failed'):
                    package.update_assistant_suite(root)
                command.assert_not_called()
            self.assertEqual((suite / 'Pupster Launcher.app/Contents/MacOS/Pupster Launcher').read_bytes(), b'original launcher')

    def test_full_builder_selects_assistant_in_check_mode_and_uses_06_paths(self):
        source = (ROOT / 'build.py').read_text()
        self.assertIn("'pupster-v0.7-'", source)
        self.assertIn("'suite_version': '0.7.0'", source)
        self.assertIn("'Pupster-Suite-0.7.0-'", source)
        self.assertIn("'dmg-content-v0.7'", source)
        self.assertIn("'pupster-assistant'", source)
        metadata = json.loads((ROOT / 'external-apps.json').read_text())
        entry = next(app for app in metadata if app['id'] == 'pupster-assistant')
        self.assertEqual(entry['version'], '0.2.0')
        full_spec = importlib.util.spec_from_file_location('sprocket_full_builder', ROOT / 'build.py')
        full = importlib.util.module_from_spec(full_spec)
        full_spec.loader.exec_module(full)
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / 'products.json').write_text('[]')
            with mock.patch.object(full, 'ROOT', root), mock.patch.object(full.platform, 'system', return_value='Darwin'), mock.patch.object(sys, 'argv', ['build.py', '--only', 'pupster-assistant', '--check', '--skip-preflight']), mock.patch.object(package, 'build_assistant', return_value=None) as build:
                full.main()
            build.assert_called_once()
            self.assertTrue(build.call_args.kwargs['check'])
            self.assertFalse((root / 'dist').exists())

    def test_check_mode_typechecks_without_writing_a_staged_app(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            runtime = root / 'node'
            runtime.write_bytes(b'fixture node')
            with mock.patch.object(package.shutil, 'which', return_value='/usr/bin/xcrun'), mock.patch.object(package, 'node_runtime', return_value=runtime), mock.patch.object(package.subprocess, 'check_output', return_value='/mock/macos.sdk'), mock.patch.object(package, 'run') as command:
                entry = package.build_assistant(root, root / 'stage', ['x86_64-apple-darwin'], {}, check=True, verified=True)
            self.assertIsNone(entry)
            self.assertFalse((root / 'stage').exists())
            args = command.call_args.args[0]
            self.assertIn('-typecheck', args)
            self.assertNotIn('-o', args)
            self.assertNotIn('-O', args)

    def test_legacy_hq_updater_keeps_version_paths_and_existing_assistant(self):
        import hq_bundle as hq
        helper = (ROOT / 'hq_bundle.py').read_text()
        self.assertIn("SUITE_VERSION = '0.7.0'", helper)
        self.assertIn("'pupster-v0.7-macos'", helper)
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            original, old = complete_suite(root, '0.7.0')
            assistant_path = 'Apps/Pupster Assistant.app'
            (original / assistant_path).mkdir()
            (original / assistant_path / 'preserved.txt').write_text('Sprocket retained')
            old['apps']['pupster-assistant'] = {'path': assistant_path, 'version': '0.1.0', 'name': 'Pupster Assistant'}
            (original / 'suite.json').write_text(json.dumps(old))
            (root / 'products.json').write_text(json.dumps([{'id': 'pupster-launcher', 'folder': 'pupster-launcher'}]))
            def command(args, **kwargs):
                if args[0] == 'cargo' and 'build' in args:
                    fake_launcher(root / 'build-cache' / args[args.index('--target') + 1] / 'release/pupster-launcher')
                elif args[0] == 'ditto':
                    shutil.copytree(args[1], args[2], dirs_exist_ok=True)
                elif args[0] == 'hdiutil':
                    Path(args[-1]).write_bytes(b'fixture DMG')
            def launcher(product, targets, env, stage):
                fake_launcher(stage / 'Pupster Launcher.app/Contents/MacOS/Pupster Launcher')
            def bundle(root, stage, *args, **kwargs):
                (stage / 'Apps/Pupster HQ.app').mkdir()
                return {'path': 'Apps/Pupster HQ.app', 'version': '1.3.0', 'name': 'Pupster HQ'}
            builder = types.SimpleNamespace(TOOLCHAIN='1.95.0', run=command, preflight=mock.Mock(), font_input=mock.Mock(), mac_bundle=launcher, notices=mock.Mock(), dependency_notices=mock.Mock(), sha256=package.sha)
            with mock.patch.dict(hq.os.environ, {'PUPSTER_SUITE_EXISTING': str(original), 'PUPSTER_NOTARY_PROFILE': ''}), mock.patch.object(hq.platform, 'system', return_value='Darwin'), mock.patch.object(hq.platform, 'mac_ver', return_value=('12.7.6', (), '')), mock.patch.object(hq, 'check_approvals'), mock.patch.object(hq, 'run', side_effect=command), mock.patch.object(hq, 'build_hq', side_effect=bundle), mock.patch.dict(sys.modules, {'build': builder}):
                stage, image = hq.update_hq_suite(root)
            installed = json.loads((stage / 'suite.json').read_text())
            self.assertEqual(installed['suite_version'], '0.7.0')
            self.assertEqual(len(installed['apps']), 16)
            self.assertEqual(installed['apps']['pupster-assistant'], old['apps']['pupster-assistant'])
            self.assertEqual((stage / assistant_path / 'preserved.txt').read_text(), 'Sprocket retained')
            self.assertTrue(image.exists())

    def test_bundle_uses_local_resources_reused_runtime_and_narrow_ats(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / 'sources/pupster-assistant'
            (source / 'server').mkdir(parents=True)
            (source / 'server/local.mjs').write_text('fixture local server')
            (source / 'data').mkdir()
            (source / 'data/chats.json').write_text('private fixture')
            (source / '.env').write_text('private fixture')
            (root / 'branding').mkdir()
            (root / 'branding/pupster-assistant.icns').write_bytes(b'fixture icon')
            runtime = root / 'runtime/node'
            runtime.parent.mkdir()
            runtime.write_bytes(b'fixture node')
            (runtime.parent / 'LICENSE').write_text('Node licence fixture')
            calls = []
            def command(args, **kwargs):
                calls.append(args)
                if 'swiftc' in args:
                    Path(args[args.index('-o') + 1]).write_bytes(b'fixture native wrapper')
            with mock.patch.object(package.shutil, 'which', return_value='/usr/bin/xcrun'), mock.patch.object(package, 'node_runtime', return_value=runtime), mock.patch.object(package.subprocess, 'check_output', return_value='/mock/macos.sdk'), mock.patch.object(package, 'run', side_effect=command):
                entry = package.build_assistant(root, root / 'stage', ['x86_64-apple-darwin'], {}, verified=True)
            app = root / 'stage' / entry['path']
            with (app / 'Contents/Info.plist').open('rb') as stream:
                info = plistlib.load(stream)
            self.assertEqual(info['CFBundleIdentifier'], 'co.nz.pupster.assistant')
            self.assertEqual(info['CFBundleShortVersionString'], '0.2.0')
            self.assertEqual(info['LSMinimumSystemVersion'], '11.3')
            self.assertNotIn('NSAllowsArbitraryLoads', info['NSAppTransportSecurity'])
            self.assertEqual(set(info['NSAppTransportSecurity']['NSExceptionDomains']), {'127.0.0.1'})
            resources = app / 'Contents/Resources'
            self.assertTrue((resources / 'runtime/x64/node').is_file())
            self.assertTrue((resources / 'Assistant/server/local.mjs').is_file())
            self.assertFalse((resources / 'Assistant/data').exists())
            self.assertFalse((resources / 'Assistant/.env').exists())
            self.assertTrue(any(args[:2] == ['codesign', '--verify'] for args in calls))

    def test_fast_update_reuses_all15_and_compiles_only_launcher(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            original, old = complete_suite(root)
            (root / 'products.json').write_text(json.dumps([{'id': 'pupster-launcher', 'folder': 'pupster-launcher'}]))
            calls = []
            def command(args, **kwargs):
                calls.append(args)
                if args[0] == 'cargo' and 'build' in args:
                    fake_launcher(root / 'build-cache' / args[args.index('--target') + 1] / 'release/pupster-launcher')
                elif args[0] == 'ditto':
                    shutil.copytree(args[1], args[2], dirs_exist_ok=True)
                elif args[0] == 'hdiutil':
                    Path(args[-1]).write_bytes(b'fixture DMG')
            def launcher(product, targets, env, stage):
                contents = stage / 'Pupster Launcher.app/Contents'
                fake_launcher(contents / 'MacOS/Pupster Launcher')
                with (contents / 'Info.plist').open('wb') as stream:
                    plistlib.dump({'CFBundleIdentifier': 'co.nz.pupster.launcher', 'CFBundleExecutable': 'Pupster Launcher', 'CFBundleShortVersionString': '0.7.0'}, stream)
            def assistant(root, stage, *args, **kwargs):
                (stage / 'Apps/Pupster Assistant.app').mkdir()
                return {'name': 'Pupster Assistant', 'version': '0.1.0', 'path': 'Apps/Pupster Assistant.app'}
            builder = types.SimpleNamespace(TOOLCHAIN='1.95.0', run=command, preflight=mock.Mock(), font_input=mock.Mock(), mac_bundle=launcher, notices=mock.Mock(), dependency_notices=mock.Mock())
            with mock.patch.dict(package.os.environ, {'PUPSTER_SUITE_EXISTING': str(original), 'PUPSTER_NOTARY_PROFILE': ''}), mock.patch.object(package.platform, 'system', return_value='Darwin'), mock.patch.object(package.platform, 'mac_ver', return_value=('12.7.6', (), '')), mock.patch.object(package, 'check_assistant'), mock.patch.object(package, 'run', side_effect=command), mock.patch.object(package, 'build_assistant', side_effect=assistant), mock.patch.dict(sys.modules, {'build': builder}):
                stage, image = package.update_assistant_suite(root)
            installed = json.loads((stage / 'suite.json').read_text())
            self.assertEqual(installed['suite_version'], '0.7.0')
            self.assertEqual(len(installed['apps']), 16)
            self.assertTrue(image.is_file())
            for key, entry in old['apps'].items():
                self.assertEqual(installed['apps'][key], entry)
                self.assertEqual((stage / entry['path'] / 'preserved.txt').read_text(), key)
            cargo = [args for args in calls if args[0] == 'cargo' and 'build' in args]
            self.assertEqual(len(cargo), 1)
            self.assertEqual(cargo[0][cargo[0].index('-p') + 1], 'pupster-launcher')
            self.assertEqual((original / 'Pupster Launcher.app/Contents/MacOS/Pupster Launcher').read_bytes(), b'original launcher')


@unittest.skipIf(update is None, 'Source updater is only present in the complete update kit')
class UpdateChecks(unittest.TestCase):
    def fixture(self, root, paths=None):
        kit, target = root / 'kit', root / 'project'
        for name in ['build.py', 'hq_bundle.py', 'products.json', 'sources/pupster-launcher/Cargo.toml']:
            dest = target / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text('original ' + name)
        entries = []
        for path in paths or ['assistant_bundle.py', 'sources/pupster-assistant/server/local.mjs']:
            source = kit / 'payload' / path
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_text('new ' + path)
            entries.append({'path': path, 'sha256': update.sha(source)})
        (kit / 'manifest.json').write_text(json.dumps({'files': entries}))
        return kit, target, entries

    def test_patch_preserves_cache_dist_and_data_with_backups(self):
        with tempfile.TemporaryDirectory() as folder:
            kit, target, _ = self.fixture(Path(folder))
            (target / 'assistant_bundle.py').write_text('old source')
            for path in ['build-cache/keep', 'dist/keep', 'data/chats.json']:
                file = target / path
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text('untouched')
            update.apply(kit, target)
            for path in ['build-cache/keep', 'dist/keep', 'data/chats.json']:
                self.assertEqual((target / path).read_text(), 'untouched')
            self.assertEqual(next((target / 'assistant-update-backups').glob('*/assistant_bundle.py')).read_text(), 'old source')
            self.assertEqual((target / 'assistant_bundle.py').read_text(), 'new assistant_bundle.py')

    def test_all_checksums_are_verified_before_any_source_is_changed(self):
        with tempfile.TemporaryDirectory() as folder:
            kit, target, entries = self.fixture(Path(folder))
            (target / 'assistant_bundle.py').write_text('old source')
            entries[-1]['sha256'] = '0' * 64
            (kit / 'manifest.json').write_text(json.dumps({'files': entries}))
            with self.assertRaisesRegex(RuntimeError, 'checksum mismatch'):
                update.apply(kit, target)
            self.assertEqual((target / 'assistant_bundle.py').read_text(), 'old source')
            self.assertFalse((target / 'assistant-update-backups').exists())

    def test_path_traversal_cache_writes_and_generated_data_are_rejected(self):
        for bad in ['../assistant_bundle.py', '/assistant_bundle.py', 'C:/file', 'sources\\file', 'build-cache/file', 'dist/file', 'data/chats.json', 'sources/pupster-assistant/../evil', 'sources/pupster-assistant/data/chats.json', 'sources/pupster-assistant/.env']:
            with self.subTest(path=bad), self.assertRaises(RuntimeError):
                update.safe_relative(bad)

    def test_destination_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            kit, target, _ = self.fixture(root)
            outside = root / 'outside'
            outside.mkdir()
            (target / 'sources/pupster-assistant').symlink_to(outside, target_is_directory=True)
            with self.assertRaisesRegex(RuntimeError, 'symbolic link'):
                update.apply(kit, target)
            self.assertEqual(list(outside.iterdir()), [])

    def test_failed_copy_restores_old_source_and_removes_new_files(self):
        with tempfile.TemporaryDirectory() as folder:
            kit, target, _ = self.fixture(Path(folder))
            (target / 'assistant_bundle.py').write_text('old source')
            actual = update.atomic_copy
            attempts = []
            def fail_second(source, destination):
                attempts.append(destination)
                if len(attempts) == 2:
                    raise OSError('fixture copy failure')
                actual(source, destination)
            with mock.patch.object(update, 'atomic_copy', side_effect=fail_second):
                with self.assertRaisesRegex(OSError, 'fixture copy failure'):
                    update.apply(kit, target)
            self.assertEqual((target / 'assistant_bundle.py').read_text(), 'old source')
            self.assertFalse((target / 'sources/pupster-assistant/server/local.mjs').exists())


if __name__ == '__main__':
    unittest.main()
