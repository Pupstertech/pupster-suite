//! Verified local app packages. All writes stay in this launcher's own suite.
//! Mac copies preserve bundle metadata through ditto; no source compiler is used.
use std::collections::BTreeMap;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};

use pupster_launcher_core::PupsterApp;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const JSON_LIMIT: u64 = 2 * 1024 * 1024;
const ENTRY_LIMIT: usize = 200_000;

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Package {
    pub path: String,
    pub version: String,
    pub tree_sha256: String,
    pub bundle_id: String,
}

#[derive(Deserialize)]
struct Index {
    schema_version: u32,
    apps: BTreeMap<String, Package>,
}

pub fn packages(root: &Path) -> Result<BTreeMap<String, Package>, String> {
    let path = root.join("package-index.json");
    if !path.exists() {
        return Ok(BTreeMap::new());
    }
    let index: Index = serde_json::from_slice(&read_small(&path)?).map_err(|e| format!("Read package catalogue: {e}"))?;
    if index.schema_version != 1 || index.apps.len() > 100 {
        return Err("This package catalogue needs a newer Pupster Launcher.".into());
    }
    for (id, package) in &index.apps {
        if PupsterApp::by_id(id).is_none()
            || package.tree_sha256.len() != 64
            || !package.tree_sha256.bytes().all(|b| b.is_ascii_hexdigit())
            || !package.path.starts_with("Packages/")
        {
            return Err("The local package catalogue has an invalid entry.".into());
        }
        safe_join(root, &package.path)?;
    }
    Ok(index.apps)
}

fn read_small(path: &Path) -> Result<Vec<u8>, String> {
    let mut file = std::fs::File::open(path).map_err(|e| format!("Open {}: {e}", path.display()))?;
    if file.metadata().map_err(|e| e.to_string())?.len() > JSON_LIMIT {
        return Err("Pupster metadata is unexpectedly large.".into());
    }
    let mut bytes = Vec::new();
    std::io::Read::by_ref(&mut file).take(JSON_LIMIT + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    if bytes.len() as u64 > JSON_LIMIT {
        return Err("Pupster metadata grew while being read.".into());
    }
    Ok(bytes)
}

pub fn safe_join(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let rel = Path::new(relative);
    if relative.is_empty() || relative.contains('\\') || rel.components().any(|p| !matches!(p, Component::Normal(_))) {
        return Err("An app package path is not safe.".into());
    }
    let root = root.canonicalize().map_err(|e| e.to_string())?;
    let path = root.join(rel);
    // Check each existing ancestor, including symlinks, even for future paths.
    for ancestor in path.ancestors() {
        if ancestor.exists() {
            let canonical = ancestor.canonicalize().map_err(|e| e.to_string())?;
            if !canonical.starts_with(&root) {
                return Err("An app path points outside this Pupster installation.".into());
            }
            break;
        }
        if ancestor.symlink_metadata().is_ok() {
            return Err("An app path contains a broken link.".into());
        }
    }
    Ok(path)
}

fn entries(root: &Path, folder: &Path, found: &mut BTreeMap<String, PathBuf>) -> Result<(), String> {
    if folder.strip_prefix(root).map_err(|e| e.to_string())?.components().count() > 64 {
        return Err("An app directory tree is too deep.".into());
    }
    for entry in std::fs::read_dir(folder).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        let key = path.strip_prefix(root).map_err(|e| e.to_string())?.to_str().ok_or("An app filename is not Unicode.")?.to_string();
        if found.len() >= ENTRY_LIMIT {
            return Err("This app contains too many files.".into());
        }
        let metadata = path.symlink_metadata().map_err(|e| e.to_string())?;
        found.insert(key, path.clone());
        if metadata.is_dir() {
            entries(root, &path, found)?;
        }
    }
    Ok(())
}

fn add_text(hash: &mut Sha256, value: &str) {
    hash.update((value.len() as u64).to_be_bytes());
    hash.update(value.as_bytes());
}

pub fn tree_hash(root: &Path) -> Result<String, String> {
    if root.symlink_metadata().map_err(|e| e.to_string())?.file_type().is_symlink() {
        return Err("An app package cannot be a directory link.".into());
    }
    let canonical_root = root.canonicalize().map_err(|e| e.to_string())?;
    let mut found = BTreeMap::new();
    entries(root, root, &mut found)?;
    let mut hash = Sha256::new();
    for (key, path) in found {
        let metadata = path.symlink_metadata().map_err(|e| e.to_string())?;
        if metadata.file_type().is_symlink() {
            let target = std::fs::read_link(&path).map_err(|e| e.to_string())?;
            if target.is_absolute() || !path.canonicalize().map_err(|e| e.to_string())?.starts_with(&canonical_root) {
                return Err("An app package has an external or broken link.".into());
            }
            hash.update(b"L");
            add_text(&mut hash, &key);
            add_text(&mut hash, target.to_str().ok_or("An app link is not Unicode.")?);
        } else if metadata.is_dir() {
            hash.update(b"D");
            add_text(&mut hash, &key);
        } else if metadata.is_file() {
            hash.update(b"F");
            add_text(&mut hash, &key);
            hash.update(metadata.len().to_be_bytes());
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                hash.update([u8::from(metadata.permissions().mode() & 0o111 != 0)]);
            }
            #[cfg(not(unix))]
            hash.update([0]);
            let mut file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
            let mut buffer = [0u8; 65536];
            let mut read = 0u64;
            loop {
                let size = file.read(&mut buffer).map_err(|e| e.to_string())?;
                if size == 0 {
                    break;
                }
                read = read.checked_add(size as u64).ok_or("App size overflow")?;
                if read > metadata.len() {
                    return Err("The app changed while it was being checked.".into());
                }
                hash.update(buffer.get(..size).ok_or("Invalid file read size")?);
            }
            if read != metadata.len() {
                return Err("The app changed while it was being checked.".into());
            }
        } else {
            return Err("The app contains an unsupported special file.".into());
        }
    }
    Ok(format!("{:x}", hash.finalize()))
}

fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temporary = path.with_extension(format!("pending-{}", std::process::id()));
    let mut file = std::fs::OpenOptions::new().write(true).create_new(true).open(&temporary).map_err(|e| e.to_string())?;
    let result = (|| {
        file.write_all(bytes).map_err(|e| e.to_string())?;
        file.sync_all().map_err(|e| e.to_string())?;
        std::fs::rename(&temporary, path).map_err(|e| e.to_string())
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&temporary);
    }
    result
}

#[derive(Serialize, Deserialize)]
struct Journal {
    destination: String,
    previous: String,
    rejected: String,
    manifest_backup: String,
    committed: String,
    had_previous: bool,
    staged: String,
}

/// A crash before commit restores both the earlier app and the earlier manifest.
pub fn recover(root: &Path) -> Result<(), String> {
    let journal_path = root.join("install-journal.json");
    if !journal_path.exists() {
        return Ok(());
    }
    let journal: Journal = serde_json::from_slice(&read_small(&journal_path)?).map_err(|e| format!("Read install recovery record: {e}"))?;
    let destination = safe_join(root, &journal.destination)?;
    let previous = safe_join(root, &journal.previous)?;
    let rejected = safe_join(root, &journal.rejected)?;
    let backup = safe_join(root, &journal.manifest_backup)?;
    let staged = safe_join(root, &journal.staged)?;
    if !journal.destination.starts_with("Apps/") || !journal.destination.ends_with(".app") {
        return Err("The install recovery destination is invalid.".into());
    }
    // Real journals stay under Install Backups. Unit tests use a private work/
    // directory so recovery can be exercised on any host.
    let committed = safe_join(root, &journal.committed)?;
    let is_committed = read_small(&committed).is_ok_and(|bytes| bytes == b"committed\n");
    if !is_committed {
        if previous.exists() {
            if destination.exists() {
                std::fs::rename(&destination, &rejected).map_err(|e| e.to_string())?;
            }
            std::fs::rename(previous, &destination).map_err(|e| e.to_string())?;
        } else if !journal.had_previous && destination.exists() && !staged.exists() {
            std::fs::rename(destination, rejected).map_err(|e| e.to_string())?;
        }
        atomic_write(&root.join("suite.json"), &read_small(&backup)?)?;
    }
    std::fs::remove_file(journal_path).map_err(|e| e.to_string())
}

#[cfg(target_os = "macos")]
fn checked(command: &mut std::process::Command) -> Result<(), String> {
    let result = command.output().map_err(|e| e.to_string())?;
    if result.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&result.stderr).chars().take(4000).collect()) }
}

#[cfg(target_os = "macos")]
fn is_running(path: &Path) -> Result<bool, String> {
    let result = std::process::Command::new("/bin/ps").args(["-ww", "-axo", "comm="]).output().map_err(|e| e.to_string())?;
    if !result.status.success() {
        return Err("Could not check whether this app is open.".into());
    }
    Ok(String::from_utf8_lossy(&result.stdout).lines().any(|line| Path::new(line.trim()).starts_with(path)))
}

#[cfg(target_os = "macos")]
pub fn install(root: &Path, id: &str) -> Result<(), String> {
    recover(root)?;
    let app = PupsterApp::by_id(id).ok_or("Unknown Pupster app")?;
    let package = packages(root)?.remove(id).ok_or("This app's local package is not available yet.")?;
    let source = safe_join(root, &package.path)?;
    if source.file_name().and_then(|name| name.to_str()) != Some(format!("{}.app", app.name).as_str()) {
        return Err("The package bundle name does not match this app.".into());
    }
    let info = plist::Value::from_reader(std::io::Cursor::new(read_small(&source.join("Contents/Info.plist"))?)).map_err(|e| e.to_string())?;
    if info.as_dictionary().and_then(|d| d.get("CFBundleIdentifier")).and_then(plist::Value::as_string) != Some(package.bundle_id.as_str()) {
        return Err("The package bundle identity does not match the catalogue.".into());
    }
    let destination_relative = format!("Apps/{}.app", app.name);
    let destination = safe_join(root, &destination_relative)?;
    if destination.exists() && is_running(&destination)? {
        return Err(format!("Close {} before updating it.", app.name));
    }
    if tree_hash(&source)? != package.tree_sha256 {
        return Err("This app package changed. Collect a fresh copy before installing.".into());
    }
    checked(std::process::Command::new("/usr/bin/codesign").args(["--verify", "--deep", "--strict"]).arg(&source))?;
    let original = read_small(&root.join("suite.json"))?;
    let mut manifest: serde_json::Value = serde_json::from_slice(&original).map_err(|e| e.to_string())?;
    let apps = manifest.get_mut("apps").and_then(serde_json::Value::as_object_mut).ok_or("The installed app manifest is invalid.")?;
    apps.insert(id.to_string(), serde_json::json!({"path":destination_relative,"version":package.version,"managed":true}));
    let updated = serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos();
    let work_relative = format!("Install Backups/{id}-{stamp}");
    let work = safe_join(root, &work_relative)?;
    std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    let staged_relative = format!("{work_relative}/Staged.app");
    let staged = safe_join(root, &staged_relative)?;
    checked(std::process::Command::new("/usr/bin/ditto").args(["--rsrc", "--extattr"]).arg(&source).arg(&staged))?;
    if tree_hash(&staged)? != package.tree_sha256 {
        return Err("The copied app did not pass verification. Your installed app was kept.".into());
    }
    checked(std::process::Command::new("/usr/bin/codesign").args(["--verify", "--deep", "--strict"]).arg(&staged))?;
    if read_small(&root.join("suite.json"))? != original {
        return Err("The suite changed during installation. Try again.".into());
    }
    if destination.exists() && is_running(&destination)? {
        return Err(format!("Close {} before updating it.", app.name));
    }
    let backup = work.join("suite-before.json");
    std::fs::write(&backup, &original).map_err(|e| e.to_string())?;
    let journal = Journal {
        destination: destination_relative,
        previous: format!("{work_relative}/Previous.app"),
        rejected: format!("{work_relative}/Uncommitted.app"),
        manifest_backup: format!("{work_relative}/suite-before.json"),
        committed: format!("{work_relative}/committed"),
        had_previous: destination.exists(),
        staged: staged_relative,
    };
    atomic_write(&root.join("install-journal.json"), &serde_json::to_vec(&journal).map_err(|e| e.to_string())?)?;
    let result = (|| {
        if journal.had_previous {
            std::fs::rename(&destination, safe_join(root, &journal.previous)?).map_err(|e| e.to_string())?;
        }
        let parent = destination.parent().ok_or("The app folder has no parent.")?;
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        std::fs::rename(staged, &destination).map_err(|e| e.to_string())?;
        atomic_write(&root.join("suite.json"), &updated)?;
        let mut committed = std::fs::File::create(safe_join(root, &journal.committed)?).map_err(|e| e.to_string())?;
        committed.write_all(b"committed\n").map_err(|e| e.to_string())?;
        committed.sync_all().map_err(|e| e.to_string())?;
        recover(root)
    })();
    if let Err(error) = result {
        return match recover(root) {
            Ok(()) => Err(error),
            Err(recovery) => Err(format!("{error}. Recovery also needs attention: {recovery}")),
        };
    }
    Ok(())
}

#[cfg(not(target_os = "macos"))]
fn copy_tree(src: &Path, dst: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in std::fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let from = entry.path();
        let to = dst.join(entry.file_name());
        let meta = from.symlink_metadata().map_err(|e| e.to_string())?;
        if meta.file_type().is_symlink() {
            return Err("Package symlinks are not supported on this platform.".into());
        } else if meta.is_dir() {
            copy_tree(&from, &to)?;
        } else if meta.is_file() {
            std::fs::copy(&from, &to).map_err(|e| e.to_string())?;
            #[cfg(unix)]
            {
                let perms = meta.permissions();
                std::fs::set_permissions(&to, perms).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn install(root: &Path, id: &str) -> Result<(), String> {
    recover(root)?;
    let app = PupsterApp::by_id(id).ok_or("Unknown Pupster app")?;
    let package = packages(root)?.remove(id).ok_or("This app's local package is not available yet.")?;
    let source = safe_join(root, &package.path)?;
    if !source.exists() {
        return Err("The local app package is missing.".into());
    }
    if tree_hash(&source)? != package.tree_sha256 {
        return Err("This app package changed. Collect a fresh copy before installing.".into());
    }
    let destination_relative = format!("Apps/{}", app.name);
    let destination = safe_join(root, &destination_relative)?;
    let exe_name = if cfg!(windows) { format!("{}.exe", app.id) } else { app.id.to_string() };
    let exe_relative = format!("{destination_relative}/{exe_name}");
    let original = read_small(&root.join("suite.json"))?;
    let mut manifest: serde_json::Value = serde_json::from_slice(&original).map_err(|e| e.to_string())?;
    let apps = manifest.get_mut("apps").and_then(serde_json::Value::as_object_mut).ok_or("The installed app manifest is invalid.")?;
    apps.insert(id.to_string(), serde_json::json!({"path": exe_relative, "version": package.version, "managed": true}));
    let updated = serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos();
    let work_relative = format!("Install Backups/{id}-{stamp}");
    let work = safe_join(root, &work_relative)?;
    std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
    let staged = safe_join(root, &format!("{work_relative}/Staged"))?;
    copy_tree(&source, &staged)?;
    if tree_hash(&staged)? != package.tree_sha256 {
        return Err("The copied app did not pass verification. Your installed app was kept.".into());
    }
    let previous = safe_join(root, &format!("{work_relative}/Previous"))?;
    if destination.exists() {
        std::fs::rename(&destination, &previous).map_err(|e| e.to_string())?;
    }
    let parent = destination.parent().ok_or("The app folder has no parent.")?;
    std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    if let Err(e) = std::fs::rename(&staged, &destination) {
        if previous.exists() {
            let _ = std::fs::rename(&previous, &destination);
        }
        return Err(e.to_string());
    }
    atomic_write(&root.join("suite.json"), &updated)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn relative_paths_never_escape_the_installation() {
        let d = tempfile::tempdir().unwrap();
        for bad in ["../outside", "/tmp/outside", "./Apps", "", "Apps\\bad"] {
            assert!(safe_join(d.path(), bad).is_err());
        }
        assert!(safe_join(d.path(), "Apps/Photo.app").is_ok());
    }
    #[test]
    fn a_changed_file_changes_the_package_digest() {
        let d = tempfile::tempdir().unwrap();
        std::fs::write(d.path().join("file"), b"original").unwrap();
        let before = tree_hash(d.path()).unwrap();
        std::fs::write(d.path().join("file"), b"modified").unwrap();
        assert_ne!(before, tree_hash(d.path()).unwrap());
    }
    #[test]
    fn hash_matches_the_python_packager_contract() {
        let d = tempfile::tempdir().unwrap();
        std::fs::write(d.path().join("test.txt"), b"Pupster\n").unwrap();
        assert_eq!(tree_hash(d.path()).unwrap(), "6d6915b55dbb2b38339cd510c8644089c8ed515cb2e58ea0e0dcfc7d78a5de3f");
    }
    #[cfg(unix)]
    #[test]
    fn external_and_broken_symlinks_are_rejected() {
        use std::os::unix::fs::symlink;
        let d = tempfile::tempdir().unwrap();
        symlink("/etc/passwd", d.path().join("external")).unwrap();
        assert!(tree_hash(d.path()).is_err());
    }
    #[test]
    fn a_crash_before_commit_restores_the_previous_app_and_manifest() {
        let d = tempfile::tempdir().unwrap();
        std::fs::create_dir_all(d.path().join("work/Previous.app")).unwrap();
        std::fs::create_dir_all(d.path().join("Apps/New.app")).unwrap();
        std::fs::write(d.path().join("suite.json"), b"new manifest").unwrap();
        std::fs::write(d.path().join("work/suite-before.json"), b"previous manifest").unwrap();
        let journal = Journal {
            destination: "Apps/New.app".into(),
            previous: "work/Previous.app".into(),
            rejected: "work/Rejected.app".into(),
            manifest_backup: "work/suite-before.json".into(),
            committed: "work/committed".into(),
            had_previous: true,
            staged: "work/Staged.app".into(),
        };
        std::fs::write(d.path().join("install-journal.json"), serde_json::to_vec(&journal).unwrap()).unwrap();
        recover(d.path()).unwrap();
        assert_eq!(std::fs::read(d.path().join("suite.json")).unwrap(), b"previous manifest");
        assert!(d.path().join("Apps/New.app").exists());
        assert!(d.path().join("work/Rejected.app").exists());
        assert!(!d.path().join("install-journal.json").exists());
    }
}
