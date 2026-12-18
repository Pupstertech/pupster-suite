//! Windows only: embed the app icon and version info (VERSIONINFO) into `pupster-effects.exe`.
//!
//! On every other target this does nothing. A missing resource compiler is a warning, so a
//! cross-compile from macOS or Linux still links, unless `PUPSTER_EFFECTS_REQUIRE_WINRES=1` turns it
//! into an error (for release builds).

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../../assets/app-icon/pupster-effects.ico");
    println!("cargo:rerun-if-env-changed=PUPSTER_EFFECTS_REQUIRE_WINRES");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let mut res = winresource::WindowsResource::new();
    res.set_icon("../../assets/app-icon/pupster-effects.ico")
        .set("ProductName", "Pupster Effects")
        .set("FileDescription", "Pupster Effects motion graphics and visual effects")
        .set("LegalCopyright", "Copyright (c) 2026 The Pupster Effects contributors. MIT OR Apache-2.0.")
        .set("OriginalFilename", "pupster-effects.exe")
        .set("InternalName", "pupster-effects");
    if let Err(e) = res.compile() {
        if std::env::var_os("PUPSTER_EFFECTS_REQUIRE_WINRES").is_some() {
            panic!("embedding Windows resources failed: {e}");
        }
        println!("cargo:warning=pupster-effects.exe built without icon/version resources: {e}");
    }
}
