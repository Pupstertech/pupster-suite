Pupster Suite 0.7.0 / Pupster Assistant 0.2.0 / help revision 3
Prepared 16 October 2026.

Checks completed in the preparation environment (Linux):
- 110 Sprocket Node tests passed, including answer retrieval, local API,
  official logo delivery, saved history, previous identifiers and unchanged
  original chat messages/database contents.
- 112 targeted Rust tests passed across the compatibility library and Photo,
  Vector, Film, Film templates, Slides, Design and Sound document crates.
- 32 Python packaging/launcher tests passed. Six earlier partial-updater tests
  are skipped because those old updater implementations are superseded.
- Eight full-source updater tests passed, including checksum rejection,
  source rollback, retained cache/OCR/documents, profile aliases, file
  associations, application-directory identity and app-install rollback.
- All 13 native Rust workspace manifests parse; source formatting passes.
- Registry dependency versions and checksums match all 13 original lockfiles.
- Python 3.8 syntax and shell syntax checks passed.
- All 141 JavaScript files and 28 inline scripts passed syntax checks.
- 9,289 active code files passed the retired-branding audit.
- Active code is audited for retired branding. Original legal notices and
  read-only previous-file identifiers are deliberately retained.
- The Sprocket sidebar PNG matches the supplied Pupster P mark by SHA-256:
  18eeae92c4053c2d433d42642befd710f27e90b2e6f22aa2729ff8a137f488c6

Target-Mac checks:
This archive contains source, not prebuilt applications. Swift/AppKit/WebKit,
all native editor builds, signing, Finder associations, window appearance and
launch must be checked on the target Mac. The updater compiles and verifies
all rebuilt app signatures, then verifies the launcher's actual executable
version and 16-app catalogue before opening it. Mac commands in Python tests
are mocked. No completed browser visual check is claimed.
Default builds are ad-hoc signed and are not Apple-notarised.

Knowledge coverage:
946 prepared answer records; 921 enabled; 25 unverified records withheld;
3,772 prepared question phrasings. Sprocket uses local prepared responses,
not a language model. Existing documents and chat databases are not included.
Remote Mesh/network access, support request delivery and charging are not
implemented by this branding update. Reports remain local drafts; planned
paid support requires separate Senior Admin authorisation at NZ$200/hour.
