//! Windows only: embed the app icon and version info (VERSIONINFO) into `pupster-writer.exe`, so it
//! shows in Explorer, the taskbar, the Start menu and Alt-Tab.
//!
//! On every other target this does nothing. A missing resource compiler is a warning, so a
//! cross-compile from macOS or Linux still links, unless `PUPSTER_WRITER_REQUIRE_WINRES=1` turns it
//! into an error (for release builds).

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../../assets/app-icon/pupster-writer.ico");
    println!("cargo:rerun-if-env-changed=PUPSTER_WRITER_REQUIRE_WINRES");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let mut res = winresource::WindowsResource::new();
    res.set_icon("../../assets/app-icon/pupster-writer.ico")
        .set("ProductName", "Pupster Writer")
        .set("FileDescription", "Pupster Writer word processor")
        .set("CompanyName", "Te Manga Tuia Ltd trading as Pupster")
        .set("LegalCopyright", "Copyright (c) the Pupster Writer authors. MIT OR Apache-2.0.")
        .set("OriginalFilename", "pupster-writer.exe")
        .set("InternalName", "pupster-writer");
    if let Err(e) = res.compile() {
        if std::env::var_os("PUPSTER_WRITER_REQUIRE_WINRES").is_some() {
            eprintln!("embedding Windows resources failed: {e}");
            std::process::exit(1);
        }
        println!("cargo:warning=pupster-writer.exe built without icon/version resources: {e}");
    }
}
