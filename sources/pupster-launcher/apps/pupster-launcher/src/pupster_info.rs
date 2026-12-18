//! Read-only diagnostics used by the package verifier. No window or instance lock.
use pupster_launcher_core::catalog::{PUPSTER_VERSION, SUITE};
use std::io::{self, Write};
use std::process::ExitCode;

pub fn print_report() -> ExitCode {
    let Ok(executable) = std::env::current_exe() else {
        eprintln!("Could not determine the Pupster Launcher executable.");
        return ExitCode::FAILURE;
    };
    let mut output = format!("pupster-info\t1\nversion\t{PUPSTER_VERSION}\nexecutable\t{}\n", executable.display());
    for app in &SUITE {
        output.push_str(&format!("app\t{}\t{}\n", app.id, app.name));
    }
    if let Err(error) = io::stdout().lock().write_all(output.as_bytes()) {
        eprintln!("Could not write the launcher report: {error}");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}
