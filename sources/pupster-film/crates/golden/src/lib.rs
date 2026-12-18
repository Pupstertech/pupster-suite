//! Golden-image tests for Pupster Film's renderer (test-only crate; the library is empty).
//!
//! `tests/golden.rs` builds small procedural projects (no media files), renders one frame of each
//! through the CPU reference compositor (`pupster-film-render`) and compares it with a committed PNG
//! in `goldens/` using `pupster_film_testkit::golden`. The same scenes are composited on the GPU
//! (`pupster-film-gpu`) when an adapter is available and compared with the CPU result.
//!
//! Regenerate references with `PUPSTER_FILM_BLESS=1 cargo test -p pupster-film-golden`.
