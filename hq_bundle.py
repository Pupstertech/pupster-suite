"""Package Pupster HQ and update the existing suite without rebuilding every editor."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import uuid

HQ_VERSION = '1.3.0'
SUITE_VERSION = '0.7.0'
# Official Node LTS files, verified against nodejs.org's release SHASUMS256.txt.
NODE_VERSION = '22.23.3'
NODE_HASHES = {
    'x64': '8a677b0219178efd6eb0e475457c4afb452b521a92f6e67845a73bd85727f2a8',
    'arm64': '23b25245dcfb9af7262f8ff142e9e2e0af025368117329e7a7458a51e5922f53',
}

def run(args, cwd=None, env=None):
    print(' '.join(str(a) for a in args), flush=True)
    subprocess.run([str(a) for a in args], cwd=cwd, env=env, check=True)

def sha(path):
    result=hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024*1024), b''): result.update(block)
    return result.hexdigest()

def node_runtime(root, architecture):
    """No system-wide installation, administrator password or npm install."""
    if architecture not in NODE_HASHES: raise RuntimeError('Unsupported HQ runtime architecture: '+architecture)
    cache=Path(root)/'build-cache'/'pupster-hq-node';cache.mkdir(parents=True,exist_ok=True)
    name='node-v'+NODE_VERSION+'-darwin-'+architecture
    archive=cache/(name+'.tar.gz')
    if not archive.exists() or sha(archive)!=NODE_HASHES[architecture]:
        url='https://nodejs.org/download/release/v'+NODE_VERSION+'/'+archive.name
        temporary=archive.with_suffix('.download')
        print('Downloading the verified HQ runtime for '+architecture+'…',flush=True)
        try:
            with urllib.request.urlopen(url, timeout=60) as response, temporary.open('wb') as output:
                shutil.copyfileobj(response,output)
            if sha(temporary)!=NODE_HASHES[architecture]: raise RuntimeError('Node runtime checksum does not match the official release.')
            temporary.replace(archive)
        finally: temporary.unlink(missing_ok=True)
    output=cache/name;output.mkdir(exist_ok=True)
    # Extract only regular files we use. Never follow archive symlinks or paths.
    with tarfile.open(archive,'r:gz') as tar:
        for member_name,destination in [(name+'/bin/node',output/'node'),(name+'/LICENSE',output/'LICENSE')]:
            member=tar.getmember(member_name)
            if not member.isfile(): raise RuntimeError('Unexpected runtime archive entry: '+member_name)
            with tar.extractfile(member) as source,destination.open('wb') as target: shutil.copyfileobj(source,target)
    (output/'node').chmod(0o755)
    return output/'node'

def check_approvals(root,node=None):
    root=Path(root)
    if node is None:
        if platform.system()!='Darwin': raise RuntimeError('On this platform, run Node 22.13+ with sources/pupster-hq/tests/approvals.test.mjs.')
        release=platform.mac_ver()[0]
        if release and tuple(int(p) for p in release.split('.')[:2])<(11,3):raise RuntimeError('Pupster HQ requires macOS 11.3 or newer.')
        node=node_runtime(root,'arm64' if platform.machine().lower() in ['arm64','aarch64'] else 'x64')
    source=root/'sources'/'pupster-hq'
    print('Checking approvals in a disposable database. Your staff and workspace data are not touched.',flush=True)
    run([node,'--test','tests/approvals.test.mjs'],cwd=source)
    print('APPROVAL CHECK PASSED. HQ may now be packaged.',flush=True)
    return Path(node)

def build_hq(root,stage,targets,env,check=False,verified=False):
    root=Path(root);source=root/'sources'/'pupster-hq';wrapper=root/'sources'/'pupster-hq-macos'
    if not shutil.which('xcrun'): raise RuntimeError('Pupster HQ needs Apple Command Line Tools: xcode-select --install')
    runtimes={}
    for target in targets:
        arch='arm64' if target.startswith('aarch64') else 'x64'
        runtimes[arch]=node_runtime(root,arch)
    host_arch='arm64' if platform.machine().lower() in ['arm64','aarch64'] else 'x64'
    if not verified: check_approvals(root,runtimes.get(host_arch) or node_runtime(root,host_arch))
    sdk=subprocess.check_output(['xcrun','--sdk','macosx','--show-sdk-path'],text=True).strip()
    output=root/'build-cache'/'pupster-hq';output.mkdir(parents=True,exist_ok=True);binaries=[]
    for target in targets:
        arch=target.split('-')[0];swift_arch='arm64' if arch=='aarch64' else arch;binary=output/('hq-'+arch)
        command=['xcrun','swiftc','-sdk',sdk,'-target',swift_arch+'-apple-macosx11.3','-framework','AppKit','-framework','WebKit']
        command+=['-typecheck',wrapper/'PupsterHQ.swift'] if check else ['-O',wrapper/'PupsterHQ.swift','-o',binary]
        run(command,env=env);binaries.append(binary)
    if check:return None
    app=Path(stage)/'Apps'/'Pupster HQ.app';contents=app/'Contents';resources=contents/'Resources';macos=contents/'MacOS'
    macos.mkdir(parents=True,exist_ok=True);resources.mkdir(parents=True,exist_ok=True)
    executable=macos/'Pupster HQ'
    if len(binaries)>1:run(['lipo','-create','-output',executable]+binaries,env=env)
    else:shutil.copy2(binaries[0],executable)
    executable.chmod(0o755)
    if (resources/'HQ').exists():shutil.rmtree(resources/'HQ')
    shutil.copytree(source,resources/'HQ',ignore=shutil.ignore_patterns('workspace.sqlite*','mail.key','.env','.git','.openai','node_modules','dist','worker','*.log','__pycache__'))
    identity=os.environ.get('PUPSTER_MACOS_SIGN_IDENTITY','-')
    for arch,node in runtimes.items():
        destination=resources/'runtime'/arch/'node';destination.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(node,destination);destination.chmod(0o755)
        command=['codesign','--force','--sign',identity]
        if identity!='-':command+=['--options','runtime','--timestamp','--entitlements',wrapper/'Node.entitlements.plist']
        run(command+[destination],env=env)
        licence=Path(stage)/'Licences'/'Pupster HQ';licence.mkdir(parents=True,exist_ok=True);shutil.copy2(node.parent/'LICENSE',licence/'Node-LICENSE.txt')
    shutil.copy2(root/'branding/pupster-hq.icns',resources/'Pupster.icns')
    (resources/'Workspace.json').write_text(json.dumps({'mode':'local'})+'\n')
    info=dict(CFBundleName='Pupster HQ',CFBundleDisplayName='Pupster HQ',CFBundleExecutable='Pupster HQ',CFBundleIdentifier='co.nz.pupster.hq',CFBundlePackageType='APPL',CFBundleIconFile='Pupster.icns',CFBundleShortVersionString=HQ_VERSION,CFBundleVersion=HQ_VERSION,LSMinimumSystemVersion='11.3',NSHighResolutionCapable=True,LSMultipleInstancesProhibited=True)
    info['PupsterWorkspaceMode']='local'
    info['NSAppTransportSecurity']={'NSAllowsLocalNetworking':True,'NSExceptionDomains':{'localhost':{'NSExceptionAllowsInsecureHTTPLoads':True}}}
    with (contents/'Info.plist').open('wb') as handle:plistlib.dump(info,handle)
    command=['codesign','--force','--sign',identity]
    if identity!='-':command+=['--options','runtime','--timestamp']
    run(command+[app],env=env);run(['codesign','--verify','--deep','--strict',app],env=env)
    for name in ['README.md','VERIFICATION.md','APPROVAL-CHECK.md']:shutil.copy2(source/name,Path(stage)/'Licences'/'Pupster HQ'/name)
    return {'name':'Pupster HQ','version':HQ_VERSION,'path':'Apps/Pupster HQ.app'}

def contained(root,relative):
    rel=Path(relative)
    if rel.is_absolute() or '..' in rel.parts or not rel.parts:raise RuntimeError('Invalid suite app path')
    result=(Path(root)/rel).resolve()
    try:result.relative_to(Path(root).resolve())
    except ValueError:raise RuntimeError('Suite app path escapes its folder')
    return result

def existing_suite(root,explicit=None):
    root=Path(root);candidates=[Path(explicit).expanduser()] if explicit else list((root/'dist').glob('pupster-v*-macos/Pupster Suite'))+[Path('/Applications/Pupster Suite')]
    valid=[]
    for path in candidates:
        try:
            if (path/'DEVELOPMENT-BUILD.txt').exists() or not (path/'Pupster Launcher.app').is_dir():continue
            manifest=json.loads((path/'suite.json').read_text())
            if not isinstance(manifest.get('apps'),dict) or not manifest['apps']:continue
            for entry in manifest['apps'].values():
                contained(path,entry['path']) # Missing tiles remain missing; never block adding HQ to otherwise usable suites.
            version=tuple(int(x) for x in re.findall(r'\d+',manifest.get('suite_version','0.0.0'))[:3])
            valid.append((version,(path/'suite.json').stat().st_mtime,path,manifest))
        except (OSError,ValueError,KeyError,RuntimeError):continue
    if not valid:raise RuntimeError('An existing built Pupster Suite was not found. Build your current suite first, or set PUPSTER_SUITE_EXISTING to the folder containing Pupster Launcher.app and suite.json.')
    return max(valid,key=lambda value:(value[0],value[1]))[2:]

def update_hq_suite(root,universal=False):
    """Reuse existing app bundles; rebuild only the launcher and the new HQ app."""
    root=Path(root)
    if platform.system()!='Darwin':raise RuntimeError('The existing native Pupster Suite update must be built on your Mac.')
    release=platform.mac_ver()[0]
    if release and tuple(int(p) for p in release.split('.')[:2])<(11,3):raise RuntimeError('Pupster HQ requires macOS 11.3 or newer.')
    # This gate runs before replacing or staging any installed app.
    check_approvals(root)
    original,manifest=existing_suite(root,os.environ.get('PUPSTER_SUITE_EXISTING'))
    import build as builder
    builder.preflight('macos','pupster-launcher')
    machine=platform.machine().lower();targets=['aarch64-apple-darwin','x86_64-apple-darwin'] if universal else [('aarch64' if machine in ['arm64','aarch64'] else 'x86_64')+'-apple-darwin']
    for target in targets:run(['rustup','target','add','--toolchain',builder.TOOLCHAIN,target])
    env=os.environ.copy();env.update(CARGO_TARGET_DIR=str(root/'build-cache'),CARGO_PROFILE_RELEASE_DEBUG='0',CARGO_PROFILE_RELEASE_STRIP='symbols',CARGO_INCREMENTAL='0',GIT_TERMINAL_PROMPT='0',MACOSX_DEPLOYMENT_TARGET='11.0');env.setdefault('CARGO_BUILD_JOBS',str(min(os.cpu_count() or 2,4)))
    builder.font_input(env)
    product=next(p for p in json.loads((root/'products.json').read_text()) if p['id']=='pupster-launcher')
    from launcher_verify import rebuild_launcher
    product=rebuild_launcher(root,builder,targets,env)
    dist=root/'dist';dist.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='hq-assembly-',dir=dist) as temporary:
        assembly=Path(temporary)/'Pupster Suite';run(['ditto',original,assembly])
        builder.mac_bundle(product,targets,env,assembly)
        builder.notices(product,assembly);builder.dependency_notices(product,assembly,env)
        manifest['apps']['pupster-hq']=build_hq(root,assembly,targets,env,verified=True)
        manifest['suite_version']=SUITE_VERSION
        (assembly/'suite.json').write_text(json.dumps(manifest,indent=2)+'\n')
        sums=[builder.sha256(p)+'  '+p.relative_to(assembly).as_posix() for p in sorted(assembly.rglob('*')) if p.is_file() and p.name!='SHA256SUMS.txt']
        (assembly/'SHA256SUMS.txt').write_text('\n'.join(sums)+'\n')
        stage=dist/'pupster-v0.7-macos'/'Pupster Suite';stage.parent.mkdir(parents=True,exist_ok=True)
        if stage.exists():
            backup=stage.with_name('Pupster Suite-backup-'+uuid.uuid4().hex[:12]);stage.rename(backup);print('Previous 0.6 build preserved:',backup)
        assembly.rename(stage)
    print('Preserved existing editors and added Pupster HQ:',stage)
    output=dist/('Pupster-Suite-'+SUITE_VERSION+'-macos-'+('universal' if universal else machine)+'.dmg')
    with tempfile.TemporaryDirectory(prefix='hq-dmg-',dir=dist) as temporary:
        content=Path(temporary);(content/'Applications').symlink_to('/Applications');run(['ditto',stage,content/'Pupster Suite']);run(['hdiutil','create','-ov','-volname','Pupster Suite','-srcfolder',content,'-format','UDZO',output])
    profile=os.environ.get('PUPSTER_NOTARY_PROFILE')
    if profile:run(['xcrun','notarytool','submit',output,'--keychain-profile',profile,'--wait']);run(['xcrun','stapler','staple',output])
    print('Created:',output)
    return stage,output

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--verify',action='store_true');args=parser.parse_args()
    try:
        if args.verify:check_approvals(Path(__file__).resolve().parent)
        else:parser.error('Use --verify, or run the suite updater.')
    except (RuntimeError,OSError,ValueError,subprocess.CalledProcessError) as error:print('HQ check stopped: '+str(error),file=sys.stderr);sys.exit(1)
