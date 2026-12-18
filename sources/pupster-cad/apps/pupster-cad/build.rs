//! Windows only: embed the app icon and version info into `pupster-cad.exe`. Elsewhere a no-op.

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../../assets/app-icon/pupster-cad.ico");
    println!("cargo:rerun-if-env-changed=PUPSTER_CAD_REQUIRE_WINRES");
    println!("cargo:rerun-if-env-changed=PUPSTER_CAD_BUILD_SHA");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let mut res = winresource::WindowsResource::new();
    if std::path::Path::new("../../assets/app-icon/pupster-cad.ico").exists() {
        res.set_icon("../../assets/app-icon/pupster-cad.ico");
    }
    res.set("ProductName", "Pupster CAD")
        .set("FileDescription", "Pupster CAD computer-aided design")
        .set("CompanyName", "Te Manga Tuia Ltd trading as Pupster")
        .set("LegalCopyright", "Copyright (c) 2026 Pupster Team and the Pupster CAD contributors. MIT OR Apache-2.0.")
        .set("OriginalFilename", "pupster-cad.exe")
        .set("InternalName", "pupster-cad");
    if let Err(e) = res.compile() {
        if std::env::var_os("PUPSTER_CAD_REQUIRE_WINRES").is_some() {
            eprintln!("embedding Windows resources failed: {e}");
            std::process::exit(1);
        }
        println!("cargo:warning=pupster-cad.exe built without icon/version resources: {e}");
    }
}
