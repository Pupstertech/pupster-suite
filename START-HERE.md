PUPSTER SUITE 0.7.0

This is the complete local source for Pupster Launcher and its apps, including
Pupster Assistant 0.2.0 (Sprocket, help revision 3). Names in active source,
packages, application IDs, build settings and branding use Pupster.
Sprocket displays the supplied Pupster P image in the sidebar.

APPLY THE UPDATE
Use Update-Pupster-Branding-Mac.command from the outer Pupster-Branding-0.7.0
folder. Keep the existing complete Pupster-Suite source and built suite.
The updater verifies the payload, backs up source, rebuilds every native app,
verifies signatures and the launcher catalogue, then opens the new launcher.
Read the outer README.txt for the exact command and requirements.

BUILD THIS COMPLETE SOURCE DIRECTLY
Save work and close existing Pupster apps, then run Build-Pupster-Mac.command.
macOS 11.3+, Python 3.8+, Rust 1.95.0, CMake, Git, Apple Command Line Tools,
35 GB free disk space and internet for uncached dependencies are required.
The existing Pupster OCR app must be available; set PUPSTER_OCR_APP to its
complete .app path if it is not in the expected vendor or Applications folder.

LOCAL DATA
Documents, accounts and chat databases stay outside the application bundles.
The updater preserves existing build-cache, dist and OCR. Previous source is
saved to a sibling Pupster-Previous-Source folder. Previous installed apps are
copied to a sibling backup before an Applications update.
The full updater adds aliases for earlier profile locations after a successful
build. Existing native document identifiers and extensions remain readable.
No chat database or user's documents are shipped with this source package.

SPROCKET
Prepared local responses, 921 enabled answers and 3,772 question phrasings.
Chats are stored at Library/Application Support/Pupster/Assistant.
Report downloads remain local drafts. Mesh support is a planned service,
authorised separately by Senior Admin at NZ$200/hour.

VALIDATION
See VALIDATION.md. Native Mac compilation, signing and launch are performed by
the updater on the target Mac. This archive contains no prebuilt Mac apps.
