//! Read-only compatibility for identifiers written by earlier Pupster versions.
//! These are file-format data, not names used by the current apps.
#![forbid(unsafe_code)]
#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

const IDENTIFIERS: &[u8] = include_bytes!("../previous-identifiers.bin");

/// Canonicalise an identifier or extension, leaving arbitrary text unchanged.
pub fn canonical(value: &str) -> &str {
    let mut fields = IDENTIFIERS.split(|byte| *byte == 0).skip(1);
    while let (Some(previous), Some(current)) = (fields.next(), fields.next()) {
        if previous == value.as_bytes() {
            if let Ok(current) = std::str::from_utf8(current) {
                return current;
            }
        }
    }
    value
}

pub fn extension(value: &str) -> &str {
    let mut fields = IDENTIFIERS.split(|byte| *byte == 0).skip(1);
    while let (Some(previous), Some(current)) = (fields.next(), fields.next()) {
        if previous.eq_ignore_ascii_case(value.as_bytes()) {
            if let Ok(current) = std::str::from_utf8(current) {
                // Display labels and Rust constants can have the same spelling
                // in another case. Extensions use the lowercase machine name.
                if current
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                {
                    return current;
                }
            }
        }
    }
    value
}

pub fn extensions<'a>(values: &'a [&'a str]) -> Vec<&'a str> {
    let mut result = values.to_vec();
    let mut fields = IDENTIFIERS.split(|byte| *byte == 0).skip(1);
    while let (Some(previous), Some(current)) = (fields.next(), fields.next()) {
        if values.iter().any(|v| v.as_bytes() == current) {
            if let Ok(previous) = std::str::from_utf8(previous) {
                if previous
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
                    && !result.contains(&previous)
                {
                    result.push(previous);
                }
            }
        }
    }
    result
}

pub fn matches_id(value: &str, current: &str) -> bool {
    canonical(value) == current
}

/// The native headers are bounded; never scan a whole media file for a tag.
pub fn embedded_id(bytes: &[u8], current: &str) -> bool {
    let bytes = bytes.get(..bytes.len().min(4096)).unwrap_or(bytes);
    if bytes
        .windows(current.len().max(1))
        .any(|part| part == current.as_bytes())
    {
        return true;
    }
    let mut fields = IDENTIFIERS.split(|byte| *byte == 0).skip(1);
    while let (Some(previous), Some(candidate)) = (fields.next(), fields.next()) {
        if candidate == current.as_bytes()
            && !previous.is_empty()
            && bytes.windows(previous.len()).any(|part| part == previous)
        {
            return true;
        }
    }
    false
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    #[test]
    fn unrelated_text_is_unchanged() {
        assert_eq!(
            canonical("an ordinary document title"),
            "an ordinary document title"
        );
        assert!(!matches_id("foreign.project", "pupster-film.project"));
    }
    #[test]
    fn current_names_are_stable() {
        assert_eq!(canonical("pupster-photo"), "pupster-photo");
    }
    #[test]
    fn filename_aliases_accept_any_case() {
        for name in [
            "pupster-photo",
            "pupster-vector",
            "pupster-vector-v1",
            "pupster-slides",
            "pupster-design",
            "pupster-sound",
        ] {
            for previous in extensions(&[name]) {
                assert!(extension(previous).eq_ignore_ascii_case(name));
                assert!(extension(&previous.to_ascii_uppercase()).eq_ignore_ascii_case(name));
            }
        }
    }
    #[test]
    fn every_previous_identifier_maps_to_its_current_value() {
        let mut fields = IDENTIFIERS.split(|byte| *byte == 0).skip(1);
        while let (Some(previous), Some(current)) = (fields.next(), fields.next()) {
            let previous = std::str::from_utf8(previous).unwrap();
            let current = std::str::from_utf8(current).unwrap();
            assert_eq!(canonical(previous), current, "{previous}");
        }
    }
}
