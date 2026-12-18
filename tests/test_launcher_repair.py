"""Regression checks for stale build output and misleading Mac launch success."""
from pathlib import Path
import importlib.util
import json
import os
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time
import types
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import launcher_verify as verify
from launcher_fixture import APPS, write_launcher


class LauncherRepair(unittest.TestCase):
    def binary(self, root, **kwargs):
        return write_launcher(root / 'launcher', **kwargs)

    def suite(self, root):
        app = root / 'Pupster Launcher.app'
        executable = app / 'Contents/MacOS/Pupster Launcher'
        executable.parent.mkdir(parents=True)
        write_launcher(executable)
        with (app / 'Contents/Info.plist').open('wb') as stream:
            plistlib.dump({'CFBundleIdentifier': 'co.nz.pupster.launcher',
                          'CFBundleExecutable': 'Pupster Launcher', 'CFBundleShortVersionString': '0.7.0'}, stream)
        (root / 'Apps/Pupster HQ.app').mkdir(parents=True)
        (root / 'Apps/Pupster Assistant.app').mkdir(parents=True)
        (root / 'suite.json').write_text(json.dumps({'suite_version':'0.7.0','apps': {
            'pupster-hq': {'path': 'Apps/Pupster HQ.app'}, 'pupster-assistant': {'path':'Apps/Pupster Assistant.app'}}}))
        return app, executable.resolve()

    def test_report_passes_without_the_raw_ui_text_in_the_executable(self):
        with tempfile.TemporaryDirectory() as folder:
            binary=self.binary(Path(folder))
            self.assertNotIn(b'PUPSTER SUITE 0.5',binary.read_bytes())
            self.assertEqual(len(verify.verify_binary(binary)),64)

    def test_old_version_is_rejected_before_an_unknown_diagnostic_flag(self):
        with tempfile.TemporaryDirectory() as folder:
            binary=self.binary(Path(folder),version='0.5.0')
            with self.assertRaisesRegex(RuntimeError,'Expected Pupster Launcher'):
                verify.verify_binary(binary)
            self.assertFalse(Path(str(binary)+'.called').exists())

    def test_report_missing_an_existing_app_or_hq_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            for missing in ['pupster-hq','pupster-pos','pupster-photo']:
                binary=self.binary(Path(folder),apps={k:v for k,v in APPS.items() if k!=missing})
                with self.assertRaisesRegex(RuntimeError,'all 16'):
                    verify.verify_binary(binary)

    def test_report_for_a_different_executable_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            binary=self.binary(Path(folder),reported_path='/another/launcher')
            with self.assertRaisesRegex(RuntimeError,'different executable'):
                verify.verify_binary(binary)

    def test_duplicate_app_report_entries_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            binary=self.binary(Path(folder),duplicate=True)
            with self.assertRaisesRegex(RuntimeError,'duplicate'):
                verify.verify_binary(binary)

    def test_app_requires_real_hq_bundle_and_contained_path(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder); app, executable = self.suite(root)
            self.assertEqual(verify.verify_app(app), executable)
            shutil.rmtree(root / 'Apps/Pupster HQ.app')
            with self.assertRaisesRegex(RuntimeError, 'missing'):verify.verify_app(app)
            (root / 'suite.json').write_text(json.dumps({'suite_version':'0.7.0','apps': {'pupster-hq': {'path': '../outside.app'}}}))
            with self.assertRaisesRegex(RuntimeError, 'missing'):verify.verify_app(app)

    def test_stale_cargo_result_cleans_only_launcher_packages_and_retries(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder);(root / 'products.json').write_text(json.dumps([{'id': 'pupster-launcher', 'folder': 'pupster-launcher'}]))
            target = 'x86_64-apple-darwin';binary = root / 'build-cache' / target / 'release/pupster-launcher'
            calls = [];builds = []
            def run(args, **kwargs):
                calls.append(args)
                if 'build' in args:
                    builds.append(args);binary.parent.mkdir(parents=True, exist_ok=True)
                    write_launcher(binary,version='0.5.0' if len(builds)==1 else '0.7.0')
            verify.rebuild_launcher(root, types.SimpleNamespace(TOOLCHAIN='1.95.0', run=run), [target], {'CARGO_TARGET_DIR': str(root / 'build-cache')})
            self.assertEqual(len(builds), 2)
            clean = next(c for c in calls if 'clean' in c)
            self.assertEqual([clean[i + 1] for i, value in enumerate(clean) if value == '-p'], list(verify.PACKAGES))
            self.assertIn('--target', clean)

    def test_persistent_old_binary_stops_before_packaging(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'products.json').write_text(json.dumps([{'id':'pupster-launcher','folder':'pupster-launcher'}]))
            binary=root/'cache/x86_64-apple-darwin/release/pupster-launcher';write_launcher(binary,version='0.5.0')
            with self.assertRaisesRegex(RuntimeError,'Expected Pupster Launcher'):
                verify.rebuild_launcher(root,types.SimpleNamespace(TOOLCHAIN='1.95.0',run=mock.Mock()),['x86_64-apple-darwin'],{'CARGO_TARGET_DIR':str(root/'cache')})

    def test_universal_build_does_not_execute_a_foreign_architecture(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'products.json').write_text(json.dumps([{'id':'pupster-launcher','folder':'pupster-launcher'}]));calls=[]
            def run(args,**kwargs):
                calls.append(args)
                if 'build' in args:
                    target=args[args.index('--target')+1]
                    write_launcher(root/'cache'/target/'release/pupster-launcher')
            checked=mock.Mock(wraps=verify.verify_binary)
            with mock.patch.object(verify.platform,'machine',return_value='arm64'),mock.patch.object(verify,'verify_binary',checked):
                verify.rebuild_launcher(root,types.SimpleNamespace(TOOLCHAIN='1.95.0',run=run),['aarch64-apple-darwin','x86_64-apple-darwin'],{'CARGO_TARGET_DIR':str(root/'cache')})
            self.assertEqual(checked.call_count,1)
            self.assertIn('aarch64-apple-darwin',str(checked.call_args.args[0]))
            self.assertEqual(sum('build' in c for c in calls),2)
            self.assertEqual(sum('clean' in c for c in calls),1)

    def test_real_bundle_builder_uses_executable_report_and_correct_plist_version(self):
        import build as builder
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);target='x86_64-apple-darwin'
            write_launcher(root/'cache'/target/'release/pupster-launcher')
            product={'id':'pupster-launcher','name':'Pupster Launcher','folder':'pupster-launcher','version':'0.5.0','revision':'test'}
            with mock.patch.object(builder,'run') as signing:
                name=builder.mac_bundle(product,[target],{'CARGO_TARGET_DIR':str(root/'cache')},root/'stage')
            app=root/'stage'/name
            with (app/'Contents/Info.plist').open('rb') as stream:info=plistlib.load(stream)
            self.assertEqual(info['CFBundleShortVersionString'],'0.7.0')
            self.assertEqual(info['CFBundleIdentifier'],'co.nz.pupster.launcher')
            self.assertEqual(signing.call_count,2)
            self.assertEqual(len(verify.verify_binary(app/'Contents/MacOS/Pupster Launcher')),64)

    def test_open_checks_new_running_executable_instead_of_open_exit_code(self):
        with tempfile.TemporaryDirectory() as folder:
            app, executable = self.suite(Path(folder));calls=[]
            def run(args, **kwargs):calls.append(args);return types.SimpleNamespace(returncode=0)
            snapshots=['123 /Applications/Old/Pupster Launcher.app/Contents/MacOS/Pupster Launcher\n', '', '456 '+str(executable)+'\n']
            with mock.patch.object(verify,'verify_app',return_value=executable),mock.patch.object(verify.subprocess,'run',side_effect=run),mock.patch.object(verify.subprocess,'check_output',side_effect=snapshots),mock.patch.object(verify.time,'sleep'):
                self.assertEqual(verify.open_verified(app),456)
            self.assertEqual(calls[0],['/usr/bin/killall','-TERM','Pupster Launcher'])
            self.assertEqual(calls[1],['/usr/bin/open','-n',str(app)])

    def test_open_success_without_new_process_is_reported_as_failure(self):
        with tempfile.TemporaryDirectory() as folder:
            app,executable=self.suite(Path(folder))
            with mock.patch.object(verify,'verify_app',return_value=executable),mock.patch.object(verify.subprocess,'run',return_value=types.SimpleNamespace(returncode=0)),mock.patch.object(verify.subprocess,'check_output',return_value=''),mock.patch.object(verify.time,'sleep'):
                with self.assertRaisesRegex(RuntimeError,'not confirmed'):verify.open_verified(app)

    def test_old_process_that_does_not_quit_does_not_launch_duplicate(self):
        with tempfile.TemporaryDirectory() as folder:
            app,executable=self.suite(Path(folder));run=mock.Mock(return_value=types.SimpleNamespace(returncode=0))
            with mock.patch.object(verify,'verify_app',return_value=executable),mock.patch.object(verify.subprocess,'run',run),mock.patch.object(verify.subprocess,'check_output',return_value='123 /old/Pupster Launcher\n'),mock.patch.object(verify.time,'sleep'):
                with self.assertRaisesRegex(RuntimeError,'still running'):verify.open_verified(app)
            self.assertEqual(run.call_count,1)

    @unittest.skipUnless((ROOT.parent/'apply_update.py').is_file(), 'Earlier partial updater is superseded by the full branding updater tests')
    def test_updater_writes_fresh_timestamps_and_keeps_original_backup(self):
        spec=importlib.util.spec_from_file_location('repair_apply',ROOT.parent/'apply_update.py');updater=importlib.util.module_from_spec(spec);spec.loader.exec_module(updater)
        import hashlib
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);kit=root/'kit';target=root/'target';(kit/'payload/sources').mkdir(parents=True);(target/'sources/pupster-launcher').mkdir(parents=True)
            (target/'sources/pupster-launcher/Cargo.toml').write_text('existing');(target/'products.json').write_text('old')
            source=kit/'payload/sources/changed.rs';source.write_text('updated');os.utime(source,(946684800,946684800))
            (kit/'manifest.json').write_text(json.dumps({'files':[{'path':'sources/changed.rs','sha256':hashlib.sha256(source.read_bytes()).hexdigest()}]}))
            before=time.time()-1;updater.apply(kit,target)
            self.assertGreater((target/'sources/changed.rs').stat().st_mtime,before)
            self.assertEqual((target/'sources/changed.rs').read_text(),'updated')


if __name__ == '__main__':unittest.main()
