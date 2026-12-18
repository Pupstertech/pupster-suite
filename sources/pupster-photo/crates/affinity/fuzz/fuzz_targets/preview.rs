#![no_main]

use libfuzzer_sys::fuzz_target;

// The whole native reader (archive, object stream, model) and the preview, on arbitrary bytes.
fuzz_target!(|data: &[u8]| {
    let _ = pupster_photo_affinity::container::header(data);
    let _ = pupster_photo_affinity::preview(data);
    let _ = pupster_photo_affinity::read(data, pupster_photo_affinity::Limits { max_entry: 16 << 20, max_total: 64 << 20 });
});
