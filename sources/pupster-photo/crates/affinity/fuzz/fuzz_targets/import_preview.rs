#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    // The complete import: native document mapping, or the preview fallback.
    if pupster_photo_affinity::is_affinity(data) {
        let _ = pupster_photo_io::import("fuzz.af", data);
    }
});
