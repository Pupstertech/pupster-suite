"""Packaging contract checks. Apple compilation/signing are mocked on other OSes."""
import importlib.util
from pathlib import Path
import plistlib
import tempfile
import json
import sys
import types
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('pos_bundle', ROOT / 'pos_bundle.py')
bundle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bundle)


class PackagingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        source = self.root / 'sources/pupster-pos'
        (source / 'macos').mkdir(parents=True)
        (source / 'web/assets').mkdir(parents=True)
        for name in ['index.html', 'app.js', 'model.js', 'style.css', 'assets/pupster-pos.png']:
            (source / 'web' / name).write_text('test')
        (source / 'macos/PupsterPOS.swift').write_text('test')
        (source / 'NOTICE.md').write_text('test')
        (source / 'README.md').write_text('test')
        (self.root / 'branding').mkdir()
        (self.root / 'branding/pupster-pos.icns').write_bytes(b'icon')
        self.stage = self.root / 'dist/Pupster Suite'
        self.commands = []

    def tearDown(self):
        self.temp.cleanup()

    def fake_run(self, args, env=None):
        args = [str(arg) for arg in args]
        self.commands.append(args)
        if '-o' in args:
            Path(args[args.index('-o') + 1]).write_bytes(b'executable')
        if args[0] == 'lipo':
            Path(args[args.index('-output') + 1]).write_bytes(b'universal')

    def build(self, targets, check=False):
        with patch.object(bundle.shutil, 'which', return_value='/usr/bin/xcrun'), \
             patch.object(bundle.subprocess, 'check_output', return_value='/test/sdk'), \
             patch.object(bundle, 'run', side_effect=self.fake_run):
            return bundle.build_pos(self.root, self.stage, targets, {}, check)

    def test_single_arch_bundle_is_complete_and_manifest_points_inside_suite(self):
        entry = self.build(['x86_64-apple-darwin'])
        app = self.stage / entry['path']
        plist = plistlib.loads((app / 'Contents/Info.plist').read_bytes())
        self.assertEqual(plist['CFBundleDisplayName'], 'Pupster POS')
        self.assertEqual(plist['CFBundleIdentifier'], 'co.nz.pupster.pos')
        executable = app / 'Contents/MacOS' / plist['CFBundleExecutable']
        self.assertTrue(executable.stat().st_mode & 0o111)
        self.assertTrue((app / 'Contents/Resources/web/model.js').is_file())
        self.assertTrue((self.stage / 'Licences/Pupster POS/NOTICE.md').is_file())
        self.assertEqual(self.commands[-1][:3], ['codesign', '--verify', '--strict'])
        self.assertIn('x86_64-apple-macosx11.0', self.commands[0])

    def test_universal_uses_both_architectures(self):
        entry = self.build(['aarch64-apple-darwin', 'x86_64-apple-darwin'])
        self.assertIn('arm64-apple-macosx11.0', self.commands[0])
        self.assertIn('x86_64-apple-macosx11.0', self.commands[1])
        self.assertEqual((self.stage / entry['path'] / 'Contents/MacOS/Pupster POS').read_bytes(), b'universal')

    def test_check_only_typechecks_without_creating_app(self):
        self.assertIsNone(self.build(['x86_64-apple-darwin'], check=True))
        self.assertIn('-typecheck', self.commands[0])
        self.assertFalse(self.stage.exists())

    def test_missing_apple_tools_produces_actionable_error(self):
        with patch.object(bundle.shutil, 'which', return_value=None):
            with self.assertRaisesRegex(RuntimeError, 'Command Line Tools'):
                bundle.build_pos(self.root, self.stage, ['x86_64-apple-darwin'], {})

    def test_complete_suite_has_all_fourteen_apps_and_one_launcher(self):
        build_spec = importlib.util.spec_from_file_location('suite_builder', ROOT / 'build.py')
        builder = importlib.util.module_from_spec(build_spec)
        build_spec.loader.exec_module(builder)
        products = json.loads((ROOT / 'products.json').read_text())
        (self.root / 'products.json').write_text(json.dumps(products))
        ocr = types.ModuleType('ocr_bundle')
        ocr.prepare_ocr = lambda root: ('test-ocr', '0.1.0')

        def stage_ocr(root, source, version, stage, identity):
            (stage / 'Apps/Pupster OCR.app').mkdir(parents=True)
            return {'name': 'Pupster OCR', 'version': version, 'path': 'Apps/Pupster OCR.app'}

        def native_app(product, targets, env, destination):
            name = product['name'] + '.app'
            (destination / name).mkdir(parents=True, exist_ok=True)
            return name

        ocr.stage_ocr = stage_ocr
        commands = []
        with patch.object(builder, 'ROOT', self.root), \
             patch.object(builder.platform, 'system', return_value='Darwin'), \
             patch.object(builder.platform, 'machine', return_value='x86_64'), \
             patch.object(builder, 'font_input'), \
             patch.object(builder, 'mac_bundle', side_effect=native_app), \
             patch.object(builder, 'notices'), patch.object(builder, 'dependency_notices'), \
             patch.object(builder, 'run', side_effect=lambda args, **kw: commands.append([str(x) for x in args])), \
             patch.object(bundle.shutil, 'which', return_value='/usr/bin/xcrun'), \
             patch.object(bundle.subprocess, 'check_output', return_value='/test/sdk'), \
             patch.object(bundle, 'run', side_effect=self.fake_run), \
             patch.dict(sys.modules, {'ocr_bundle': ocr, 'pos_bundle': bundle}), \
             patch.object(sys, 'argv', ['build.py', '--skip-preflight']):
            builder.main()
        stage = self.root / 'dist/pupster-v0.4-macos/Pupster Suite'
        manifest = json.loads((stage / 'suite.json').read_text())
        self.assertEqual(manifest['suite_version'], '0.4.0')
        self.assertEqual(len(manifest['apps']), 14)
        for item in manifest['apps'].values():
            self.assertTrue(item['path'].startswith('Apps/'))
            self.assertTrue((stage / item['path']).is_dir())
        self.assertTrue((stage / 'Pupster Launcher.app').is_dir())
        self.assertEqual(manifest['apps']['pupster-pos']['name'], 'Pupster POS')
        dmg = next(command for command in commands if command[0] == 'hdiutil')
        self.assertTrue(dmg[-1].endswith('Pupster-Suite-0.4.0-macos-x86_64.dmg'))


if __name__ == '__main__':
    unittest.main()
