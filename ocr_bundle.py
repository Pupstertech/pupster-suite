#!/usr/bin/env python3
"""Package the actual OCR .app referenced by the supplied archive into Pupster Suite.

The archive's OCR documents are user data and are never shipped. Its app entry
is a symlink to ~/Applications/Pupster OCR Studio.app. Resolve that on the build
Mac and copy the application, never ship an external shortcut in the product.
"""
from pathlib import Path
import os,plistlib,shutil,subprocess,re

OCR_NAME='Pupster OCR.app'

def validate_app(path):
    path=Path(path).expanduser().resolve()
    info=path/'Contents/Info.plist'
    if not info.is_file():return None
    try:
        metadata=plistlib.loads(info.read_bytes())
    except (OSError,ValueError,plistlib.InvalidFileException):return None
    executable=metadata.get('CFBundleExecutable','')
    if not isinstance(executable,str) or not executable or Path(executable).name!=executable:return None
    binary=path/'Contents/MacOS'/executable
    if not binary.is_file():return None
    return path,metadata

def find_ocr(root):
    override=os.environ.get('PUPSTER_OCR_APP')
    candidates=[Path(override).expanduser()] if override else []
    candidates += [root/'vendor'/OCR_NAME,root/'sources/pupster-ocr'/OCR_NAME]
    for base in [Path.home()/'Applications',Path('/Applications'),Path.home()/'Downloads/Pupster OCR',Path.home()/'Desktop/Pupster OCR']:
        candidates.extend([base/'Pupster OCR Studio.app',base/OCR_NAME])
    for p in candidates:
        valid=validate_app(p)
        if valid:return valid
    raise RuntimeError('The OCR archive contains a shortcut to the real app. The build looked for Pupster OCR Studio.app in your Applications folders and could not find its executable. The complete suite was NOT created. Set PUPSTER_OCR_APP to the real .app path and rerun. No OCR documents have been copied.')

def copy_app(source,dest):
    if dest.exists():shutil.rmtree(dest)
    dest.parent.mkdir(parents=True,exist_ok=True)
    # Native ditto preserves executable bits and macOS bundle metadata.
    subprocess.run(['ditto',str(source),str(dest)],check=True)
    # External symlinks would break when moving the suite to another computer.
    base=dest.resolve()
    for p in dest.rglob('*'):
        if p.is_symlink():
            resolved=p.resolve()
            if resolved!=base and base not in resolved.parents:
                raise RuntimeError('OCR has a dependency outside its app bundle: '+str(p)+'. A standalone OCR bundle is required before publishing this suite.')
    checked=validate_app(dest)
    if not checked:raise RuntimeError('Copied OCR application is incomplete: '+str(dest))
    binary=dest/'Contents/MacOS'/checked[1]['CFBundleExecutable']
    data=binary.read_bytes()[:1024*1024]
    if data.startswith(b'#!'):
        text=data.decode('utf-8',errors='replace')
        # An absolute per-user runtime path would leave a packaged shortcut in disguise.
        if re.search(r'/Users/|\$HOME/(?:Applications|Downloads)|~/Applications',text):
            raise RuntimeError('OCR launcher refers to a runtime outside its app bundle. The incomplete OCR app was NOT added to the installer. Source entry point: '+str(source/'Contents/MacOS'/checked[1]['CFBundleExecutable']))


def prepare_ocr(root):
    source,metadata=find_ocr(root)
    cached=root/'vendor'/OCR_NAME
    if source.resolve()!=cached.resolve():
        print('Importing the actual OCR app into the suite build: '+str(source),flush=True)
        copy_app(source,cached)
    return cached,metadata

def stage_ocr(root,source,metadata,stage,sign_identity='-'):
    dest=stage/'Apps'/OCR_NAME;copy_app(source,dest)
    resources=dest/'Contents/Resources';resources.mkdir(exist_ok=True)
    shutil.copy2(root/'branding/pupster-ocr.icns',resources/'Pupster.icns')
    info=dest/'Contents/Info.plist';meta=plistlib.loads(info.read_bytes())
    meta.update(CFBundleName='Pupster OCR',CFBundleDisplayName='Pupster OCR',CFBundleIconFile='Pupster.icns')
    with info.open('wb') as out:plistlib.dump(meta,out)
    args=['codesign','--force','--deep','--sign',sign_identity]
    if sign_identity!='-':args+=['--options','runtime','--timestamp']
    subprocess.run(args+[str(dest)],check=True)
    subprocess.run(['codesign','--verify','--deep','--strict',str(dest)],check=True)
    # Verify the exact copied executable exists. Do not change its entry point.
    if not validate_app(dest):raise RuntimeError('Packaged OCR entry point is missing')
    return {'path':'Apps/'+OCR_NAME,'version':str(metadata.get('CFBundleShortVersionString','1.0.0')),'name':'Pupster OCR'}
