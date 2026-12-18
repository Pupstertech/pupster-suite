//! Windows only: embed the app icon and version info (VERSIONINFO) into `pupster-photo.exe`.
//!
//! On every other target this does nothing. A missing resource compiler is a warning, so a
//! cross-compile from macOS or Linux still links, unless `PUPSTER_PHOTO_REQUIRE_WINRES=1` (set by the
//! release workflow) turns it into an error.

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../../assets/app-icon/pupster-photo.ico");
    println!("cargo:rerun-if-env-changed=PUPSTER_PHOTO_REQUIRE_WINRES");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let mut res = winresource::WindowsResource::new();
    res.set_icon("../../assets/app-icon/pupster-photo.ico")
        .set("ProductName", "Pupster Photo")
        .set("FileDescription", "Pupster Photo image editor")
        .set("CompanyName", "Te Manga Tuia Ltd trading as Pupster")
        .set("LegalCopyright", "Copyright (c) the Pupster Photo authors. MIT OR Apache-2.0.")
        .set("OriginalFilename", "pupster-photo.exe")
        .set("InternalName", "pupster-photo");
    if let Err(e) = res.compile() {
        if std::env::var_os("PUPSTER_PHOTO_REQUIRE_WINRES").is_some() {
            panic!("embedding Windows resources failed: {e}");
        }
        println!("cargo:warning=pupster-photo.exe built without icon/version resources: {e}");
    }
}
