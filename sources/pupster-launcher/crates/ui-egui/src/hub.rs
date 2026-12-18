//! Pupster's local application workspace. No numbered catalog or upstream promotion.
use crate::app::{Dialog, Host, LauncherUi, TitleBar};
use crate::theme::{self, Tokens, rgb, tint};
use egui::{Align, Color32, CornerRadius, Layout, Rect, RichText, Sense, Stroke, Ui, vec2};
use pupster_launcher_core::protocol::Command;

fn sections() -> [&'static str; 5] {
    [tl!("All apps"), tl!("Documents"), tl!("Creative"), tl!("Media"), tl!("Utilities")]
}

fn category(id: &str) -> usize {
    match id {
        "pupster-writer" | "pupster-slides" | "pupster-sheets" => 1,
        "pupster-photo" | "pupster-vector" | "pupster-design" | "pupster-cad" | "pupster-paint" => 2,
        "pupster-film" | "pupster-effects" | "pupster-light" | "pupster-sound" | "pupster-video" | "pupster-stream" => 3,
        _ => 4,
    }
}

impl LauncherUi {
    pub(crate) fn show_hub(&mut self, ui: &mut Ui, host: &mut dyn Host) {
        let t = Tokens::get(ui.ctx());
        egui::Panel::top("pupster_title")
            .exact_size(96.0)
            .resizable(false)
            .frame(egui::Frame::new().fill(t.bg).inner_margin(egui::Margin::symmetric(24, 0)))
            .show(ui, |ui| {
                if host.title_bar() != TitleBar::Native {
                    crate::widgets::title_bar_drag(ui);
                }
                ui.horizontal_centered(|ui| {
                    if host.title_bar() == TitleBar::MacOs {
                        ui.add_space(66.0);
                    }
                    ui.add(egui::Image::new(crate::icons::pupster_mark()).alt_text("Pupster").fit_to_exact_size(vec2(58.0, 58.0)));
                    ui.add_space(10.0);
                    // Give the text a bounded height, so horizontal_centered
                    // centres the whole two-line block beside the left logo.
                    ui.allocate_ui_with_layout(vec2(300.0, 58.0), Layout::top_down(Align::Min), |ui| {
                        ui.set_min_height(58.0);
                        ui.add_space(5.0);
                        ui.label(RichText::new("Pupster Launcher").size(23.0).family(theme::semibold()).color(t.ink_strong));
                        ui.label(RichText::new(tl!("Everything in one place")).size(12.0).color(t.muted));
                    });
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if host.title_bar() == TitleBar::Custom {
                            crate::widgets::window_buttons(ui, 48.0);
                        }
                        if let Some(update) = self.launcher_update.clone()
                            && ui.button(RichText::new(tl!("Update available")).size(12.0).color(t.ink_strong)).clicked()
                        {
                            self.dialog = Some(Dialog::LauncherUpdate(update));
                        }
                        ui.label(
                            RichText::new(format!("PUPSTER SUITE {}", pupster_launcher_core::catalog::PUPSTER_VERSION)).size(11.0).color(t.muted),
                        );
                    });
                });
            });
        egui::Panel::left("pupster_navigation")
            .exact_size(194.0)
            .resizable(false)
            .frame(egui::Frame::new().fill(t.sunken).inner_margin(egui::Margin::symmetric(16, 24)))
            .show(ui, |ui| {
                ui.label(RichText::new(tl!("WORKSPACE")).size(11.0).color(t.muted));
                ui.add_space(18.0);
                for (i, label) in sections().iter().enumerate() {
                    let selected = self.hub_section == i;
                    let response = ui.add_sized(
                        [ui.available_width(), 42.0],
                        egui::Button::new(RichText::new(*label).size(14.0).color(if selected { t.invert_fg } else { t.ink }))
                            .fill(if selected { t.invert_bg } else { Color32::TRANSPARENT })
                            .stroke(Stroke::NONE)
                            .corner_radius(10),
                    );
                    if response.clicked() {
                        self.hub_section = i;
                        self.legal_open = false;
                    }
                    ui.add_space(6.0);
                }
                ui.with_layout(Layout::bottom_up(Align::Min), |ui| {
                    if ui.link(tl!("Terms and conditions")).clicked() {
                        self.legal_open = true;
                    }
                    if ui.button(tl!("Settings")).clicked() {
                        self.dialog = Some(Dialog::Settings);
                    }
                    if ui.button(tl!("Contact Pupster")).clicked() {
                        ui.ctx().open_url(egui::OpenUrl::new_tab("https://www.pupster.co.nz/contact"));
                    }
                    if ui.button(tl!("Refresh apps")).clicked() {
                        self.send(Command::Detect);
                    }
                    ui.add_space(10.0);
                    if ui.link(tl!("Remote servicing available")).clicked() {
                        self.open_support_setup(ui, host);
                    }
                    ui.label(RichText::new(tl!("Your apps. Your files.")).size(12.0).color(t.muted));
                });
            });
        egui::CentralPanel::default().frame(egui::Frame::new().fill(t.sunken).inner_margin(egui::Margin::same(28))).show(ui, |ui| {
            self.support_banner(ui, host);
            if self.legal_open {
                self.legal_page(ui);
                return;
            }
            ui.horizontal_wrapped(|ui| {
                ui.vertical(|ui| {
                    let heading =
                        if self.hub_section == 0 { tl!("Your apps") } else { sections().get(self.hub_section).copied().unwrap_or(tl!("Your apps")) };
                    ui.label(RichText::new(heading).size(29.0).family(theme::semibold()).color(t.ink_strong));
                    ui.label(RichText::new(tl!("Choose a tool and get started.")).size(14.0).color(t.muted));
                });
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    ui.add(egui::TextEdit::singleline(&mut self.search).hint_text(tl!("Search apps")).desired_width(190.0).margin(vec2(14.0, 11.0)));
                    if ui.add_sized([124.0, 40.0], egui::Button::new(tl!("IT service")).fill(t.invert_bg).corner_radius(9)).clicked() {
                        self.dialog = Some(Dialog::ItService);
                    }
                });
            });
            ui.add_space(24.0);
            // Show every bundled app, independent of legacy installed/update filters.
            self.settings.filter = crate::settings::Filter::All;
            // Installation state and saved sort choices never move an app's home.
            self.settings.sort = crate::settings::SortKey::Suite;
            self.settings.sort_descending = false;
            let mut ids = self.visible_ids();
            ids.retain(|id| self.hub_section == 0 || category(id) == self.hub_section);
            egui::ScrollArea::vertical().auto_shrink(false).show(ui, |ui| {
                if ids.is_empty() {
                    ui.label(tl!("No apps match"));
                }
                self.hub_tiles(ui, &ids);
                ui.add_space(20.0);
                ui.label(RichText::new(tl!("Included with Pupster Suite")).size(12.0).color(t.muted));
            });
        });
    }

    fn hub_tiles(&mut self, ui: &mut Ui, ids: &[&'static str]) {
        let width = ui.available_width().max(1.0);
        let gap = 16.0;
        let cols = (((width + gap) / 230.0).floor() as usize).max(1);
        let tile_w = ((width - gap * (cols.saturating_sub(1) as f32)) / cols as f32).max(1.0);
        let height = 216.0;
        let rows = ids.len().div_ceil(cols);
        let (area, _) = ui.allocate_exact_size(vec2(width, rows as f32 * (height + gap)), Sense::hover());
        for (i, id) in ids.iter().enumerate() {
            let min = area.min + vec2((i % cols) as f32 * (tile_w + gap), (i / cols) as f32 * (height + gap));
            self.hub_tile(ui, id, Rect::from_min_size(min, vec2(tile_w, height)));
        }
    }

    fn hub_tile(&mut self, ui: &mut Ui, id: &str, rect: Rect) {
        let Some(entry) = self.entry(id).cloned() else { return };
        let t = Tokens::get(ui.ctx());
        let color = rgb(entry.app.color);
        let hover = ui.rect_contains_pointer(rect);
        let p = ui.painter_at(rect);
        p.rect(
            rect,
            CornerRadius::same(16),
            t.bg,
            Stroke::new(if hover { 1.5 } else { 1.0 }, if hover { color } else { t.line }),
            egui::StrokeKind::Inside,
        );
        let icon_rect = Rect::from_min_size(rect.min + vec2(18.0, 16.0), vec2(64.0, 64.0));
        p.rect_filled(icon_rect.expand(3.0), CornerRadius::same(14), tint(color, 0.08));
        if let Some(icon) = crate::icons::app(id) {
            egui::Image::new(icon).paint_at(ui, icon_rect);
        }
        let ready = entry.installed.is_some();
        p.circle_filled(egui::pos2(rect.right() - 24.0, rect.top() + 28.0), 4.0, if ready { t.good } else { t.warn });
        let inner = Rect::from_min_max(rect.min + vec2(20.0, 94.0), rect.max - vec2(20.0, 16.0));
        let mut child = ui.new_child(egui::UiBuilder::new().max_rect(inner).layout(Layout::top_down(Align::Min)));
        child.set_clip_rect(rect.intersect(ui.clip_rect()));
        child.add(egui::Label::new(RichText::new(entry.app.name).size(19.0).family(theme::semibold()).color(t.ink_strong)).truncate());
        child.add_space(3.0);
        let tagline = crate::i18n::tr_ctx(crate::i18n::current(), entry.app.id, entry.app.tagline);
        child.add(egui::Label::new(RichText::new(tagline).size(12.5).color(t.muted)).truncate());
        child.with_layout(Layout::bottom_up(Align::Min), |ui| {
            let updating = matches!(entry.status(self.platform, self.caps.manage_apps), pupster_launcher_core::status::AppStatus::UpdateAvailable);
            let label = if entry.job.is_some() {
                tl!("Installing…")
            } else if updating {
                tl!("Update")
            } else if ready {
                tl!("Open")
            } else {
                tl!("Install")
            };
            let button = egui::Button::new(RichText::new(label).size(13.0).color(t.ink))
                .fill(tint(color, if hover { 0.22 } else { 0.10 }))
                .stroke(Stroke::NONE)
                .corner_radius(9);
            if ui
                .add_enabled(entry.job.is_none(), button.min_size(vec2(inner.width(), 34.0)))
                .on_hover_text(if ready { entry.app.name } else { tl!("Install this app") })
                .clicked()
            {
                if ready && !updating {
                    self.send(Command::Launch { app: id.to_string() });
                } else {
                    self.send(Command::Install { app: id.to_string() });
                }
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_app_is_in_one_user_facing_category() {
        for app in &pupster_launcher_core::SUITE {
            assert!((1..=4).contains(&category(app.id)));
        }
        assert_eq!(category("pupster-ocr"), 4);
        assert_eq!(category("pupster-writer"), 1);
    }
}
