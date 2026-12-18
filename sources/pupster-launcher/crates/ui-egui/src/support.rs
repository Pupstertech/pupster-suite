//! Attended support and an offline legal page inside the native launcher.
use crate::app::{Host, LauncherUi};
use crate::theme::{self, Tokens};
use egui::{RichText, Ui, vec2};
use pupster_launcher_core::support::{SetupCheck, SupportPermission, SupportSnapshot, SupportState, TERMS_VERSION};

impl LauncherUi {
    pub(crate) fn open_support_setup(&mut self, ui: &Ui, host: &mut dyn Host) {
        self.support_price = false;
        self.support_consent = false;
        self.dialog = Some(crate::app::Dialog::SupportSetup);
        if let Err(e) = host.check_support_setup() {
            self.toast(ui.ctx(), e, true);
        }
    }

    pub(crate) fn support_setup_dialog(&mut self, ui: &mut Ui, host: &mut dyn Host) -> bool {
        ui.set_width((ui.ctx().content_rect().width() - 96.0).clamp(260.0, 540.0));
        let t = Tokens::get(ui.ctx());
        ui.heading(tl!("Remote support setup"));
        ui.label(tl!("Remote servicing is available from Pupster at NZ$200 per hour."));
        let ready = host.support_readiness();
        let status = host.support_snapshot();
        let active = status.active();
        if active {
            ui.label(RichText::new(support_label(&status)).strong().color(t.warn));
        } else if ready.checking {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(tl!("Checking remote support setup…"));
            });
            ui.ctx().request_repaint_after(std::time::Duration::from_millis(100));
        } else if ready.ready() {
            ui.label(RichText::new(tl!("This computer is ready. Access stays off until you approve a session.")).color(t.good));
        } else {
            ui.label(tl!("Finish the items below before requesting remote support."));
        }
        ui.add_space(12.0);
        egui::ScrollArea::vertical().id_salt("support_setup_scroll").max_height((ui.ctx().content_rect().height() - 310.0).max(160.0)).show(
            ui,
            |ui| {
                for (label, check) in [
                    (tl!("Pupster support app installed and verified"), ready.agent),
                    (tl!("Secure connection to Pupster"), ready.connection),
                    (tl!("Screen Recording permission"), ready.screen),
                    (tl!("Keyboard and mouse permission"), ready.control),
                    (tl!("Temporary access and Stop access"), ready.attended),
                ] {
                    ui.horizontal(|ui| {
                        let mut checked = check == SetupCheck::Ready;
                        ui.add_enabled(false, egui::Checkbox::new(&mut checked, label));
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            let status = match check {
                                SetupCheck::Ready => tl!("Ready"),
                                SetupCheck::NeedsAttention => tl!("Needs setup"),
                                SetupCheck::NotChecked => tl!("Not checked"),
                            };
                            ui.label(RichText::new(status).size(12.0).color(if checked { t.good } else { t.muted }));
                        });
                    });
                    ui.add_space(4.0);
                }
                let mut always_ask = true;
                ui.add_enabled(false, egui::Checkbox::new(&mut always_ask, tl!("Ask my permission for every session")));
                ui.add_space(8.0);
                if ready.checked && ready.agent != SetupCheck::Ready {
                    ui.label(tl!("Pupster needs to finish installing or linking its support app on this computer."));
                } else if ready.checked && ready.attended != SetupCheck::Ready {
                    ui.label(tl!("Pupster needs to update the support app so it can verify setup and temporary access."));
                } else if ready.checked && ready.connection != SetupCheck::Ready {
                    ui.label(tl!("The support app has not confirmed a secure connection. Check your internet connection or contact Pupster."));
                }
                if ready.existing_service {
                    ui.label(tl!("An existing remote support installation was found. Pupster must link it to temporary launcher sessions."));
                }
                if self.platform.is_some_and(|p| p.os == pupster_launcher_core::Os::MacOs) {
                    ui.separator();
                    ui.label(tl!(
                        "Enable Pupster Mesh Agent in both Mac privacy panels, then check setup again. macOS requires you to approve these switches."
                    ));
                    ui.horizontal_wrapped(|ui| {
                        for (label, permission) in [
                            (tl!("Open Screen Recording settings"), SupportPermission::ScreenRecording),
                            (tl!("Open Accessibility settings"), SupportPermission::Accessibility),
                        ] {
                            if ui.button(label).clicked()
                                && let Err(e) = host.open_support_permission(permission)
                            {
                                self.toast(ui.ctx(), e, true);
                            }
                        }
                        if ready.agent == SetupCheck::Ready
                            && ui.button(tl!("Show support app in Finder")).clicked()
                            && let Err(e) = host.reveal_support_agent()
                        {
                            self.toast(ui.ctx(), e, true);
                        }
                    });
                }
                ui.add_space(10.0);
                ui.label(tl!("Preparing this computer does not approve remote access or start billing."));
                if ui.link(tl!("Terms and conditions")).clicked() {
                    self.legal_open = true;
                    self.dialog = None;
                }
            },
        );
        ui.add_space(12.0);
        ui.horizontal_wrapped(|ui| {
            if ui.add_enabled(!ready.checking && !active, egui::Button::new(tl!("Check setup"))).clicked()
                && let Err(e) = host.check_support_setup()
            {
                self.toast(ui.ctx(), e, true);
            }
            if ready.ready() && !active && ui.button(tl!("Request support")).clicked() {
                self.support_price = false;
                self.support_consent = false;
                self.dialog = Some(crate::app::Dialog::Support);
            }
            if ui.button(tl!("Contact Pupster")).clicked() {
                ui.ctx().open_url(egui::OpenUrl::new_tab("https://www.pupster.co.nz/contact"));
            }
        });
        if active {
            ui.label(tl!("End the current support session before changing setup."));
            if ui.button(tl!("Stop access")).clicked() {
                self.end_support(ui, host);
            }
        }
        ui.add_space(8.0);
        ui.button(tl!("Done")).clicked()
    }

    pub(crate) fn support_banner(&mut self, ui: &mut Ui, host: &mut dyn Host) {
        let status = host.support_snapshot();
        if !status.active() {
            return;
        }
        ui.ctx().request_repaint_after(std::time::Duration::from_millis(150));
        let t = Tokens::get(ui.ctx());
        egui::Frame::new().fill(t.bg).stroke(egui::Stroke::new(1.5, t.warn)).inner_margin(12).show(ui, |ui| {
            ui.horizontal_wrapped(|ui| {
                ui.label(RichText::new(support_label(&status)).strong().color(t.ink));
                if ui.add(egui::Button::new(RichText::new(tl!("Stop access")).color(t.bg)).fill(t.bad)).clicked() {
                    self.end_support(ui, host);
                }
            });
        });
        ui.add_space(12.0);
    }

    pub(crate) fn end_support(&mut self, ui: &Ui, host: &mut dyn Host) {
        match host.stop_support() {
            Ok(()) => self.toast(ui.ctx(), tl!("Support access has ended."), false),
            Err(e) => self.toast(ui.ctx(), e, true),
        }
        self.support_consent = false;
        self.support_price = false;
    }

    pub(crate) fn support_dialog(&mut self, ui: &mut Ui, host: &mut dyn Host) -> bool {
        ui.set_width((ui.ctx().content_rect().width() - 96.0).clamp(260.0, 520.0));
        let t = Tokens::get(ui.ctx());
        ui.heading(tl!("IT Support"));
        ui.add_space(8.0);
        ui.label(RichText::new(tl!("NZ$200 per hour")).size(25.0).strong().color(t.ink_strong));
        ui.label(tl!("A support request does not start billing. Pupster will confirm the work and charges before paid work begins."));
        ui.add_space(12.0);
        let status = host.support_snapshot();
        ui.label(RichText::new(support_label(&status)).strong());
        if let Some(code) = status.code.as_deref() {
            ui.label(tl!("Share this session code only with your Pupster technician:"));
            ui.label(RichText::new(code).monospace().size(22.0));
            if ui.button(tl!("Copy session code")).clicked() {
                ui.ctx().copy_text(code.to_string());
            }
        }
        ui.add_space(8.0);
        if status.active() {
            ui.label(tl!(
                "Keep this window open. Stop access cancels the request or disconnects the technician. A new session needs your permission again."
            ));
            if ui.add(egui::Button::new(tl!("Stop access")).fill(t.bad)).clicked() {
                self.end_support(ui, host);
            }
            ui.ctx().request_repaint_after(std::time::Duration::from_millis(150));
        } else {
            ui.checkbox(&mut self.support_price, tl!("I understand the NZ$200 hourly rate and accept the Terms and conditions."));
            ui.checkbox(&mut self.support_consent, tl!("I allow a Pupster technician to view and control my computer for this support session."));
            ui.label(tl!("Close private documents first. Screen recording and accessibility permissions may be requested by your computer."));
            if ui.link(tl!("Terms and conditions")).clicked() {
                self.legal_open = true;
                self.dialog = None;
            }
            let readiness = host.support_readiness();
            let configured = readiness.ready();
            if ui
                .add_enabled(
                    configured && self.support_price && self.support_consent,
                    egui::Button::new(tl!("Allow support session")).min_size(vec2(220.0, 38.0)),
                )
                .clicked()
            {
                match host.start_support() {
                    Ok(()) => {
                        self.support_price = false;
                        self.support_consent = false;
                    }
                    Err(e) => self.toast(ui.ctx(), e, true),
                }
            }
            if !configured {
                ui.label(tl!("Remote support is not configured on this computer. Contact Pupster to arrange support."));
                if readiness.checking {
                    ui.label(tl!("Checking remote support setup…"));
                    ui.ctx().request_repaint_after(std::time::Duration::from_millis(100));
                }
                if ui.button(tl!("Set up remote support")).clicked() {
                    self.open_support_setup(ui, host);
                }
            }
        }
        ui.add_space(8.0);
        if ui.button(tl!("Contact Pupster")).clicked() {
            ui.ctx().open_url(egui::OpenUrl::new_tab("https://www.pupster.co.nz/contact"));
        }
        ui.button(tl!("Close")).clicked()
    }

    pub(crate) fn legal_page(&mut self, ui: &mut Ui) {
        let t = Tokens::get(ui.ctx());
        if ui.button(tl!("Back to apps")).clicked() {
            self.legal_open = false;
        }
        ui.add_space(14.0);
        ui.label(RichText::new(tl!("Terms and conditions")).size(29.0).family(theme::semibold()).color(t.ink_strong));
        ui.label(format!("{} {TERMS_VERSION}", tl!("Version")));
        ui.add_space(16.0);
        egui::ScrollArea::vertical().id_salt("pupster_legal_scroll").show(ui, |ui| {
            for (heading, text) in legal_sections() {
                ui.label(RichText::new(heading).size(18.0).strong().color(t.ink_strong));
                ui.label(text);
                ui.add_space(18.0);
            }
            ui.label(tl!("Questions about these terms, privacy or a support invoice: contact Pupster through the Contact Pupster button."));
        });
    }
}

fn support_label(status: &SupportSnapshot) -> &'static str {
    match status.state {
        SupportState::Unavailable => tl!("Remote support is not configured"),
        SupportState::Ready => tl!("Ready to request support. Access is off."),
        SupportState::Waiting => tl!("Waiting for Pupster. Cancel at any time."),
        SupportState::Connected => tl!("Pupster is connected to your computer"),
        SupportState::Stopped => tl!("Support access has ended."),
        SupportState::Failed => tl!("The support connection failed. Contact Pupster before trying again."),
        SupportState::StopFailed => tl!("Access could not be stopped. Disconnect from the network and contact Pupster."),
    }
}

fn legal_sections() -> [(&'static str, &'static str); 7] {
    [
        (
            tl!("Using Pupster Launcher"),
            tl!(
                "Use the launcher and its apps only on computers you own or are authorised to manage. Your documents belong to you. Keep appropriate backups before repairs or significant changes."
            ),
        ),
        (
            tl!("App licences"),
            tl!(
                "Each included app keeps its supplied software licence and notices. Pupster branding does not replace those licence obligations. Installing an app does not authorise remote access."
            ),
        ),
        (
            tl!("Support charges"),
            tl!(
                "Pupster IT support is NZ$200 per hour. Before paid work begins, Pupster and the customer must agree on the scope, any minimum charge, billing increments, tax treatment and any extra costs. Opening this page or creating a support request does not start billing."
            ),
        ),
        (
            tl!("Permission and access"),
            tl!(
                "Remote support requires your permission for each session. A technician may see your screen and operate your computer, including Pupster Launcher. Close private material first. Do not share passwords or banking codes in the launcher. File copying, extra software and work beyond the agreed task require your agreement."
            ),
        ),
        (
            tl!("Ending a session"),
            tl!(
                "Use Stop access at any time to cancel a pending request or disconnect a technician. Closing or quitting the launcher also ends this launcher-managed session. You must give fresh permission to reconnect. Agreed work already completed may still be payable. If disconnection fails, disconnect your computer from the network and contact Pupster."
            ),
        ),
        (
            tl!("Privacy"),
            tl!(
                "The launcher does not send a support request or enable remote access until you allow a configured session. A support connection shares the information needed to connect your computer to Pupster. Pupster may retain agreed job and invoice records. No session recording or file collection is authorised by this consent. Ask Pupster about access to, or correction of, your personal information."
            ),
        ),
        (
            tl!("Your New Zealand rights"),
            tl!(
                "These terms do not remove rights under the Consumer Guarantees Act 1993, Fair Trading Act 1986 or Privacy Act 2020. Services must meet applicable legal guarantees. Contact Pupster about a fault, privacy concern or disputed charge so it can be addressed. New Zealand law applies."
            ),
        ),
    ]
}
