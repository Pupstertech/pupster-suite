"""Packaging contracts. Native compiler/signing commands are mocked on non-Mac hosts."""
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import plistlib
import re
import shutil
import sys
import tarfile
import tempfile
import types
import unittest
from unittest import mock

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import hq_bundle as hq
from launcher_fixture import write_launcher

class HQPackaging(unittest.TestCase):
    def test_approval_gate_runs_the_actual_isolated_workflow(self):
        node=shutil.which('node')
        if not node:self.skipTest('Node is unavailable')
        hq.check_approvals(ROOT,node)

    def test_runtime_checksum_and_regular_file_extraction(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);cache=root/'build-cache/pupster-hq-node';cache.mkdir(parents=True)
            name='node-v'+hq.NODE_VERSION+'-darwin-x64';archive=cache/(name+'.tar.gz')
            with tarfile.open(archive,'w:gz') as tar:
                for leaf,data in [('bin/node',b'fixture runtime'),('LICENSE',b'fixture licence')]:
                    info=tarfile.TarInfo(name+'/'+leaf);info.size=len(data);tar.addfile(info,io.BytesIO(data))
            with mock.patch.dict(hq.NODE_HASHES,{'x64':hq.sha(archive)}),mock.patch.object(hq.urllib.request,'urlopen',side_effect=AssertionError('Unexpected network')):
                node=hq.node_runtime(root,'x64');self.assertEqual(node.read_bytes(),b'fixture runtime');self.assertTrue(node.stat().st_mode&0o111)
                node.write_bytes(b'corrupt extracted cache');self.assertEqual(hq.node_runtime(root,'x64').read_bytes(),b'fixture runtime')

    def test_bad_runtime_download_is_rejected_before_extraction(self):
        with tempfile.TemporaryDirectory() as folder,mock.patch.object(hq.urllib.request,'urlopen',return_value=io.BytesIO(b'bad bytes')):
            with self.assertRaisesRegex(RuntimeError,'checksum'):hq.node_runtime(Path(folder),'x64')
            self.assertFalse(list(Path(folder).rglob('node')))
            self.assertFalse(list(Path(folder).rglob('*.download')))

    def test_runtime_symlink_is_never_followed(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);cache=root/'build-cache/pupster-hq-node';cache.mkdir(parents=True);name='node-v'+hq.NODE_VERSION+'-darwin-x64';archive=cache/(name+'.tar.gz')
            with tarfile.open(archive,'w:gz') as tar:
                info=tarfile.TarInfo(name+'/bin/node');info.type=tarfile.SYMTYPE;info.linkname='/etc/passwd';tar.addfile(info)
            with mock.patch.dict(hq.NODE_HASHES,{'x64':hq.sha(archive)}):
                with self.assertRaisesRegex(RuntimeError,'Unexpected runtime archive entry'):hq.node_runtime(root,'x64')

    def test_existing_suite_rejects_escaping_paths_and_developer_builds(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);stage=root/'dist/pupster-v0.4-macos/Pupster Suite';stage.mkdir(parents=True);(stage/'Pupster Launcher.app').mkdir()
            (stage/'suite.json').write_text(json.dumps({'suite_version':'0.4.0','apps':{'bad':{'path':'../../outside'}}}))
            with self.assertRaisesRegex(RuntimeError,'existing built'):hq.existing_suite(root,str(stage))
            (stage/'Apps').mkdir();(stage/'Apps/Existing.app').mkdir();(stage/'suite.json').write_text(json.dumps({'suite_version':'0.4.0','apps':{'existing':{'path':'Apps/Existing.app','version':'1'}}}))
            self.assertEqual(hq.existing_suite(root,str(stage))[0],stage)
            (stage/'DEVELOPMENT-BUILD.txt').write_text('Partial build')
            with self.assertRaisesRegex(RuntimeError,'existing built'):hq.existing_suite(root,str(stage))

    def test_approval_failure_stops_before_existing_apps_are_touched(self):
        with tempfile.TemporaryDirectory() as folder,mock.patch.object(hq.platform,'system',return_value='Darwin'),mock.patch.object(hq.platform,'mac_ver',return_value=('12.7.6',(),'')),mock.patch.object(hq,'check_approvals',side_effect=RuntimeError('Approvals failed')),mock.patch.object(hq,'existing_suite') as find,mock.patch.object(hq,'run') as run:
            with self.assertRaisesRegex(RuntimeError,'Approvals failed'):hq.update_hq_suite(Path(folder))
            find.assert_not_called();run.assert_not_called();self.assertEqual(list(Path(folder).iterdir()),[])

    def test_bundle_contains_runtime_app_resources_and_correct_launcher_identity(self):
        with tempfile.TemporaryDirectory() as folder:
            stage=Path(folder)/'stage';node=Path(folder)/'runtime/node';node.parent.mkdir();node.write_bytes(b'fixture node');(node.parent/'LICENSE').write_text('Runtime notice')
            def command(args,**kwargs):
                if 'swiftc' in args and '-o' in args:
                    target=Path(args[args.index('-o')+1]);target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(b'fixture compiled wrapper')
            with mock.patch.object(hq.shutil,'which',return_value='/usr/bin/xcrun'),mock.patch.object(hq,'node_runtime',return_value=node),mock.patch.object(hq.subprocess,'check_output',return_value='/mock/macos.sdk'),mock.patch.object(hq,'run',side_effect=command):
                entry=hq.build_hq(ROOT,stage,['x86_64-apple-darwin'],{},verified=True)
            self.assertEqual(entry['path'],'Apps/Pupster HQ.app');contents=stage/entry['path']/'Contents'
            with (contents/'Info.plist').open('rb') as f:info=plistlib.load(f)
            self.assertEqual(info['CFBundleIdentifier'],'co.nz.pupster.hq');self.assertEqual(info['CFBundleShortVersionString'],'1.3.0');self.assertTrue((contents/'Resources/runtime/x64/node').exists());self.assertTrue((contents/'Resources/HQ/server/local.mjs').exists());self.assertTrue((contents/'Resources/HQ/tests/approvals.test.mjs').exists());self.assertEqual(json.loads((contents/'Resources/Workspace.json').read_text()),{'mode':'local'});self.assertEqual(info['PupsterWorkspaceMode'],'local');self.assertFalse((contents/'Resources/HQ/.openai').exists())
            self.assertNotIn('NSAllowsArbitraryLoads',info['NSAppTransportSecurity']);self.assertFalse((contents/'Resources/HQ/mail.key').exists())

    def update_fixture(self,root):
        original=root/'dist/pupster-v0.4-macos/Pupster Suite';original.mkdir(parents=True)
        launcher=original/'Pupster Launcher.app/Contents/MacOS/Pupster Launcher';launcher.parent.mkdir(parents=True);launcher.write_bytes(b'old launcher')
        apps={}
        for name in ['Photo','Vector','Film','Light','PDF','Effects','Design','Writer','Slides','Sheets','CAD','Sound','OCR','POS','Assistant']:
            p=original/('Apps/Pupster '+name+'.app/Contents/MacOS/Pupster '+name);p.parent.mkdir(parents=True);p.write_bytes(('unchanged '+name).encode());apps[name.lower()]={'name':'Pupster '+name,'version':'0.4.0','path':str(p.parents[2].relative_to(original))}
        manifest={'suite_version':'0.4.0','apps':apps};(original/'suite.json').write_text(json.dumps(manifest));(root/'products.json').write_text(json.dumps([{'id':'pupster-launcher','folder':'pupster-launcher'}]));return original,manifest

    def test_fast_update_preserves_all_existing_editors_and_registers_hq(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);original,manifest=self.update_fixture(root);calls=[]
            def command(args,**kwargs):
                calls.append(args)
                if args[0]=='cargo' and 'build' in args:
                    target=args[args.index('--target')+1]
                    binary=root/'build-cache'/target/'release/pupster-launcher';binary.parent.mkdir(parents=True,exist_ok=True)
                    write_launcher(binary)
                if args[0]=='ditto':shutil.copytree(args[1],args[2],dirs_exist_ok=True)
                if args[0]=='hdiutil':Path(args[-1]).write_bytes(b'fixture disk image')
            def launcher(product,targets,env,stage):
                p=stage/'Pupster Launcher.app/Contents/MacOS/Pupster Launcher';p.write_bytes(b'new launcher')
            def bundle(root,stage,*args,**kwargs):
                p=stage/'Apps/Pupster HQ.app';p.mkdir();return {'name':'Pupster HQ','version':'1.3.0','path':'Apps/Pupster HQ.app'}
            builder=types.SimpleNamespace(TOOLCHAIN='1.95.0',run=command,preflight=mock.Mock(),font_input=mock.Mock(),mac_bundle=launcher,notices=mock.Mock(),dependency_notices=mock.Mock(),sha256=hq.sha)
            with mock.patch.dict(hq.os.environ,{'PUPSTER_SUITE_EXISTING':str(original),'PUPSTER_NOTARY_PROFILE':''}),mock.patch.object(hq.platform,'system',return_value='Darwin'),mock.patch.object(hq.platform,'mac_ver',return_value=('12.7.6',(),'')),mock.patch.object(hq,'check_approvals'),mock.patch.object(hq,'run',side_effect=command),mock.patch.object(hq,'build_hq',side_effect=bundle),mock.patch.dict(sys.modules,{'build':builder}):
                stage,image=hq.update_hq_suite(root)
            installed=json.loads((stage/'suite.json').read_text());self.assertEqual(len(installed['apps']),16);self.assertEqual(installed['suite_version'],'0.7.0');self.assertTrue(image.exists());self.assertEqual((original/'Pupster Launcher.app/Contents/MacOS/Pupster Launcher').read_bytes(),b'old launcher')
            for entry in manifest['apps'].values():self.assertEqual((stage/entry['path']).is_dir(),True)
            builds=[args for args in calls if args[0]=='cargo'];self.assertEqual(len(builds),1);self.assertEqual(builds[0][builds[0].index('-p')+1],'pupster-launcher')

    def test_launcher_catalog_and_icon_contracts_match_the_bundle(self):
        source=ROOT/'sources/pupster-launcher';catalog=(source/'crates/core/src/catalog.rs').read_text();self.assertIn('pub const SUITE: [PupsterApp; 16]',catalog);self.assertEqual(len(re.findall(r'app\(\s*"pupster-hq",\s*"Pupster HQ"',catalog)),1)
        self.assertIn('"pupster-hq" =>',(source/'crates/ui-egui/src/icons.rs').read_text());self.assertTrue((source/'assets/app-icons/pupster-hq.png').exists());self.assertTrue((ROOT/'branding/pupster-hq.icns').exists())

if __name__=='__main__':unittest.main()
