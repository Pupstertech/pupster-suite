//! Windows only: embed the app icon and version info (VERSIONINFO) into `pupster-vector.exe`.
//!
//! On every other target this does nothing. A missing resource compiler is a warning, so a
//! cross-compile from macOS or Linux still links, unless `PUPSTER_VECTOR_REQUIRE_WINRES=1` turns it into
//! an error (for release builds).

fn main() -> Result<(), String> {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../../assets/app-icon/pupster-vector.ico");
    println!("cargo:rerun-if-env-changed=PUPSTER_VECTOR_REQUIRE_WINRES");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return Ok(());
    }
    let mut res = winresource::WindowsResource::new();
    res.set_icon("../../assets/app-icon/pupster-vector.ico")
        .set("ProductName", "Pupster Vector")
        .set("FileDescription", "Pupster Vector vector illustration editor")
        .set("CompanyName", "Te Manga Tuia Ltd trading as Pupster")
        .set("LegalCopyright", "Copyright (c) the Pupster Vector authors. MIT OR Apache-2.0.")
        .set("OriginalFilename", "pupster-vector.exe")
        .set("InternalName", "pupster-vector");
    if let Err(e) = res.compile() {
        if std::env::var_os("PUPSTER_VECTOR_REQUIRE_WINRES").is_some() {
            return Err(format!("embedding Windows resources failed: {e}"));
        }
        println!("cargo:warning=pupster-vector.exe built without icon/version resources: {e}");
    }
    Ok(())
}
