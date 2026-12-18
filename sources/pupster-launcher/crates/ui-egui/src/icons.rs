//! Bundled images: each Pupster App's icon and the launcher's own.

use egui::ImageSource;

/// The 128 px icon of a Pupster App.
pub fn app(id: &str) -> Option<ImageSource<'static>> {
    Some(match id {
        "pupster-photo" => egui::include_image!("../../../assets/app-icons/pupster-photo.png"),
        "pupster-vector" => egui::include_image!("../../../assets/app-icons/pupster-vector.png"),
        "pupster-film" => egui::include_image!("../../../assets/app-icons/pupster-film.png"),
        "pupster-light" => egui::include_image!("../../../assets/app-icons/pupster-light.png"),
        "pupster-pdf" => egui::include_image!("../../../assets/app-icons/pupster-pdf.png"),
        "pupster-effects" => egui::include_image!("../../../assets/app-icons/pupster-effects.png"),
        "pupster-design" => egui::include_image!("../../../assets/app-icons/pupster-design.png"),
        "pupster-writer" => egui::include_image!("../../../assets/app-icons/pupster-writer.png"),
        "pupster-slides" => egui::include_image!("../../../assets/app-icons/pupster-slides.png"),
        "pupster-sheets" => egui::include_image!("../../../assets/app-icons/pupster-sheets.png"),
        "pupster-cad" => egui::include_image!("../../../assets/app-icons/pupster-cad.png"),
        "pupster-sound" => egui::include_image!("../../../assets/app-icons/pupster-sound.png"),
        "pupster-ocr" => egui::include_image!("../../../assets/app-icons/pupster-ocr.png"),
        "pupster-hq" => egui::include_image!("../../../assets/app-icons/pupster-hq.png"),
        "pupster-pos" => egui::include_image!("../../../assets/app-icons/pupster-pos.png"),
        "pupster-assistant" => egui::include_image!("../../../assets/app-icons/pupster-assistant.png"),
        "pupster-stream" => egui::include_image!("../../../assets/app-icons/pupster-stream.png"),
        "pupster-video" => egui::include_image!("../../../assets/app-icons/pupster-video.png"),
        "pupster-paint" => egui::include_image!("../../../assets/app-icons/pupster-paint.png"),
        "pupster-file-organiser" => egui::include_image!("../../../assets/app-icons/pupster-file-organiser.png"),
        "pupster-recovery" => egui::include_image!("../../../assets/app-icons/pupster-recovery.png"),
        "pupster-calculator" => egui::include_image!("../../../assets/app-icons/pupster-calculator.png"),
        _ => return None,
    })
}

/// The Pupster wordmark, as supplied: dark ink for light backgrounds, white for dark ones.
/// An Pupster trademark, not covered by the MIT/Apache license (`docs/brand/LICENSE-brand.txt`).
pub fn pupster_logo(dark_background: bool) -> ImageSource<'static> {
    if dark_background {
        egui::include_image!("../../../docs/brand/pupster-logo-white.png")
    } else {
        egui::include_image!("../../../docs/brand/pupster-logo.png")
    }
}

/// The Pupster wordmark's width / height (its SVG view box: 1038.05 × 108).
pub const PUPSTER_LOGO_ASPECT: f32 = 800.0 / 300.0;

/// A social service's logo (Simple Icons, white, for tinting), by its name in `catalog::SOCIAL`.
pub fn social(service: &str) -> Option<ImageSource<'static>> {
    Some(match service {
        "X" => egui::include_image!("../../../assets/social/x.svg"),
        "YouTube" => egui::include_image!("../../../assets/social/youtube.svg"),
        "TikTok" => egui::include_image!("../../../assets/social/tiktok.svg"),
        "Instagram" => egui::include_image!("../../../assets/social/instagram.svg"),
        "LinkedIn" => egui::include_image!("../../../assets/social/linkedin.svg"),
        _ => return None,
    })
}

/// The Pupster "A" mark in blue, as supplied: the launcher's app icon and pupster.co.nz's favicon.
pub fn pupster_mark() -> ImageSource<'static> {
    egui::include_image!("../../../docs/brand/pupster-mark-centred.png")
}
