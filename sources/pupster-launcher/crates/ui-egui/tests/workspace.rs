//! Behaviour checks for the Pupster local workspace. Upstream catalog-layout
//! tests remain in tests/ for reference; they describe the UI replaced here.
use egui_kittest::Harness;
use egui_kittest::kittest::Queryable;
use pupster_launcher_core::protocol::{Backend, Capabilities, Command, Event, LatestRelease, Origin};
use pupster_launcher_core::{Arch, InstallSource, Installed, Os, Platform, SUITE};
use pupster_launcher_ui_egui::{Host, LauncherUi, Settings};
use std::cell::RefCell;
use std::rc::Rc;

struct Fake {
    events: Vec<Event>,
    sent: Rc<RefCell<Vec<Command>>>,
}
impl Backend for Fake {
    fn send(&mut self, c: Command) {
        self.sent.borrow_mut().push(c);
    }
    fn poll(&mut self) -> Vec<Event> {
        std::mem::take(&mut self.events)
    }
    fn capabilities(&self) -> Capabilities {
        Capabilities { manage_apps: true, self_update: false, reveal_label: "Show in Finder" }
    }
    fn platform(&self) -> Option<Platform> {
        Some(Platform { os: Os::MacOs, arch: Arch::X64 })
    }
    fn now(&self) -> i64 {
        1_791_500_000
    }
}
struct LocalHost;
impl Host for LocalHost {}
type Commands = Rc<RefCell<Vec<Command>>>;
fn harness(missing_ocr: bool) -> (Harness<'static, Option<LauncherUi>>, Commands) {
    harness_with_host(missing_ocr, LocalHost)
}

fn harness_with_host(missing_ocr: bool, mut host: impl Host + 'static) -> (Harness<'static, Option<LauncherUi>>, Commands) {
    pupster_launcher_ui_egui::i18n::set_test_lang(pupster_launcher_ui_egui::Lang::EN);
    let sent = Rc::new(RefCell::new(Vec::new()));
    let events = SUITE
        .iter()
        .flat_map(|app| {
            let installed = if missing_ocr && app.id == "pupster-ocr" {
                None
            } else {
                Some(Installed {
                    version: None,
                    source: InstallSource::MacApp,
                    location: format!("/Applications/Pupster Suite/Apps/{}.app", app.name),
                    package: None,
                })
            };
            [
                Event::Detected { app: app.id.into(), installed },
                Event::Latest { app: app.id.into(), latest: LatestRelease::None, from: Origin::PupsterApi },
            ]
        })
        .collect();
    let mut backend = Some(Fake { events, sent: sent.clone() });
    let h = Harness::builder().with_size(egui::vec2(1600.0, 1260.0)).with_theme(egui::Theme::Light).build_ui_state(
        move |ui, state: &mut Option<LauncherUi>| {
            if state.is_none()
                && let Some(b) = backend.take()
            {
                *state = Some(LauncherUi::new(
                    ui.ctx(),
                    Box::new(b),
                    Settings { theme: pupster_launcher_ui_egui::theme::ThemeChoice::Light, notify: false, ..Settings::default() },
                ));
            }
            if let Some(l) = state.as_mut() {
                l.logic(&ui.ctx().clone(), &mut host);
                l.ui(ui, &mut host);
            }
        },
        None,
    );
    (h, sent)
}

#[test]
fn workspace_has_all_original_pupster_names_and_no_catalog_promotions() {
    let (mut h, _) = harness(false);
    h.run();
    let names = ["Photo", "Vector", "Film", "Light", "PDF", "Effects", "Design", "Writer", "Slides", "Sheets", "CAD", "Sound", "OCR", "HQ", "POS"];
    for name in names {
        assert!(h.query_all_by_label_contains(&format!("Pupster {name}")).count() > 0);
    }
    for removed in ["Classic apps", "New apps", "Like Adobe", "Join the community", "Pupster support"] {
        assert_eq!(h.query_all_by_label_contains(removed).count(), 0);
    }
    assert_eq!(h.query_all_by_label("Open").count(), SUITE.len());
    if let Some(dir) = std::env::var_os("PUPSTER_PREVIEW_DIR") {
        h.render().unwrap().save(std::path::Path::new(&dir).join("Pupster-Launcher-Preview.png")).unwrap();
    }
}

#[test]
fn categories_filter_the_tools_and_open_sends_the_correct_app_command() {
    let (mut h, sent) = harness(false);
    h.run();
    h.get_by_label("Documents").click();
    h.run();
    assert_eq!(h.query_all_by_label("Open").count(), 3);
    assert_eq!(h.query_all_by_label_contains("Pupster Photo").count(), 0);
    assert!(h.query_all_by_label_contains("Pupster Writer").count() > 0);
    let buttons = h.query_all_by_label("Open").collect::<Vec<_>>();
    buttons[0].click();
    h.run();
    assert!(
        sent.borrow()
            .iter()
            .any(|c| matches!(c,Command::Launch {app} if ["pupster-writer","pupster-slides","pupster-sheets"].contains(&app.as_str())))
    );
}

#[test]
fn ocr_opens_only_the_bundled_app_entry() {
    let (mut h, sent) = harness(false);
    h.run();
    h.get_by_label("Utilities").click();
    h.run();
    let buttons = h.query_all_by_label("Open").collect::<Vec<_>>();
    assert_eq!(buttons.len(), 5);
    buttons[1].click();
    h.run();
    assert!(sent.borrow().iter().any(|c| matches!(c,Command::Launch {app} if app=="pupster-ocr")));
}

#[test]
fn an_ocr_missing_from_the_suite_cannot_be_launched() {
    let (mut h, sent) = harness(true);
    h.run();
    h.get_by_label("Utilities").click();
    h.run();
    assert_eq!(h.query_all_by_label("Open").count(), 4);
    assert_eq!(h.query_all_by_label("Install").count(), 1);
    h.get_by_label("Install").click();
    h.run();
    assert!(sent.borrow().iter().any(|c| matches!(c, Command::Install {app} if app=="pupster-ocr")));
    assert!(!sent.borrow().iter().any(|c| matches!(c,Command::Launch {app} if app=="pupster-ocr")));
}

#[test]
fn pos_launches_from_the_same_local_workspace() {
    let (mut h, sent) = harness(false);
    h.run();
    h.get_by_label("Utilities").click();
    h.run();
    assert!(h.query_all_by_label_contains("Pupster POS").count() > 0);
    let buttons = h.query_all_by_label("Open").collect::<Vec<_>>();
    buttons[3].click();
    h.run();
    assert!(sent.borrow().iter().any(|c| matches!(c,Command::Launch {app} if app=="pupster-pos")));
}

#[test]
fn hq_opens_from_the_same_workspace() {
    let (mut h, sent) = harness(false);
    h.run();
    h.get_by_label("Utilities").click();
    h.run();
    assert!(h.query_all_by_label_contains("Pupster HQ").count() > 0);
    let buttons = h.query_all_by_label("Open").collect::<Vec<_>>();
    buttons[2].click();
    h.run();
    assert!(sent.borrow().iter().any(|c| matches!(c,Command::Launch {app} if app=="pupster-hq")));
}

#[test]
fn legal_page_stays_inside_the_launcher() {
    let (mut h, _) = harness(false);
    h.run();
    h.get_by_label("Terms and conditions").click();
    h.run();
    assert_eq!(h.query_all_by_label("Back to apps").count(), 1);
    assert_eq!(h.query_all_by_label("Support charges").count(), 1);
    h.get_by_label("Back to apps").click();
    h.run();
    assert_eq!(h.query_all_by_label("Open").count(), SUITE.len());
}

#[test]
fn it_service_shows_coming_soon_without_requesting_support() {
    let (mut h, _) = harness(false);
    h.run();
    h.get_by_label("IT service").click();
    h.run();
    assert_eq!(h.query_all_by_label("Coming soon").count(), 1);
    assert_eq!(h.query_all_by_label("NZ$200 per hour").count(), 0);
    assert_eq!(h.query_all_by_label("Allow support session").count(), 0);
    assert_eq!(h.query_all_by_label("Pupster is connected to your computer").count(), 0);
    h.get_by_label("Close").click();
    h.run();
    assert_eq!(h.query_all_by_label("Coming soon").count(), 0);
    assert_eq!(h.query_all_by_label("Open").count(), SUITE.len());
}

#[test]
fn support_needs_both_permissions_and_the_stop_button_revokes_access() {
    use pupster_launcher_core::support::{SetupCheck, SupportReadiness, SupportSnapshot, SupportState};
    use std::cell::Cell;
    struct AttendedHost {
        state: SupportState,
        starts: Rc<Cell<usize>>,
        stops: Rc<Cell<usize>>,
    }
    impl Host for AttendedHost {
        fn check_support_setup(&mut self) -> Result<(), String> {
            Ok(())
        }
        fn support_readiness(&mut self) -> SupportReadiness {
            SupportReadiness {
                checked: true,
                agent: SetupCheck::Ready,
                connection: SetupCheck::Ready,
                screen: SetupCheck::Ready,
                control: SetupCheck::Ready,
                attended: SetupCheck::Ready,
                ..Default::default()
            }
        }
        fn support_snapshot(&mut self) -> SupportSnapshot {
            SupportSnapshot { state: self.state, code: None }
        }
        fn start_support(&mut self) -> Result<(), String> {
            self.starts.set(self.starts.get() + 1);
            self.state = SupportState::Connected;
            Ok(())
        }
        fn stop_support(&mut self) -> Result<(), String> {
            self.stops.set(self.stops.get() + 1);
            self.state = SupportState::Stopped;
            Ok(())
        }
    }
    let starts = Rc::new(Cell::new(0));
    let stops = Rc::new(Cell::new(0));
    let (mut h, _) = harness_with_host(false, AttendedHost { state: SupportState::Ready, starts: starts.clone(), stops: stops.clone() });
    h.run_steps(6);
    h.get_by_label("IT service").click();
    h.run_steps(6);
    assert_eq!(h.query_all_by_label("Coming soon").count(), 1);
    assert_eq!(starts.get(), 0);
    h.get_by_label("Close").click();
    h.run_steps(6);
    h.get_by_label("Settings").click();
    h.run_steps(6);
    h.get_by_label("Set up remote support").click();
    h.run_steps(6);
    h.get_by_label("Request support").click();
    h.run_steps(6);
    h.get_by_label("I understand the NZ$200 hourly rate and accept the Terms and conditions.").click();
    h.run_steps(6);
    h.get_by_label("Allow support session").click();
    h.run_steps(6);
    assert_eq!(starts.get(), 0);
    h.get_by_label("I allow a Pupster technician to view and control my computer for this support session.").click();
    h.run_steps(6);
    h.get_by_label("Allow support session").click();
    h.run_steps(5);
    assert_eq!(starts.get(), 1);
    h.query_all_by_label("Stop access").last().unwrap().click();
    h.run_steps(3);
    assert_eq!(stops.get(), 1);
    assert_eq!(h.query_all_by_label("Pupster is connected to your computer").count(), 0);
    h.get_by_label("Allow support session").click();
    h.run_steps(2);
    assert_eq!(starts.get(), 1); // Stopping does not carry permission into a new session.
}

#[test]
fn the_single_left_brand_has_a_vertically_centred_heading() {
    let (mut h, _) = harness(false);
    h.run();
    let heading = h.get_by_label("Pupster Launcher").rect();
    let subtitle = h.get_by_label("Everything in one place").rect();
    let logo = h.get_by_label("Pupster").rect();
    assert_eq!(h.query_all_by_label("Pupster").count(), 1);
    assert!((heading.union(subtitle).center().y - logo.center().y).abs() < 5.0, "heading: {heading:?}, subtitle: {subtitle:?}, logo: {logo:?}");
}

#[test]
fn remote_setup_is_reachable_from_settings_and_does_not_grant_access() {
    let (mut h, _) = harness(false);
    h.run();
    h.get_by_label("Settings").click();
    h.run();
    assert_eq!(h.query_all_by_label("Remote support").count(), 1);
    h.get_by_label("Set up remote support").click();
    h.run();
    assert_eq!(h.query_all_by_label("Remote support setup").count(), 1);
    for label in [
        "Pupster support app installed and verified",
        "Secure connection to Pupster",
        "Screen Recording permission",
        "Keyboard and mouse permission",
        "Temporary access and Stop access",
        "Ask my permission for every session",
        "Open Screen Recording settings",
        "Open Accessibility settings",
        "Check setup",
    ] {
        assert_eq!(h.query_all_by_label(label).count(), 1, "{label}");
    }
    assert_eq!(h.query_all_by_label("Request support").count(), 0);
    assert_eq!(h.query_all_by_label("Pupster is connected to your computer").count(), 0);
    if let Some(dir) = std::env::var_os("PUPSTER_PREVIEW_DIR") {
        h.render().unwrap().save(std::path::Path::new(&dir).join("Pupster-Support-Setup-Preview.png")).unwrap();
    }
}

#[test]
fn a_legacy_service_or_missing_permission_cannot_bypass_the_setup_gate() {
    use pupster_launcher_core::support::{SetupCheck, SupportReadiness, SupportSnapshot, SupportState};
    use std::cell::Cell;
    struct IncompleteHost(Rc<Cell<usize>>);
    impl Host for IncompleteHost {
        fn support_snapshot(&mut self) -> SupportSnapshot {
            SupportSnapshot { state: SupportState::Ready, code: None }
        }
        fn support_readiness(&mut self) -> SupportReadiness {
            SupportReadiness {
                checked: true,
                agent: SetupCheck::Ready,
                connection: SetupCheck::Ready,
                control: SetupCheck::Ready,
                attended: SetupCheck::Ready,
                existing_service: true,
                ..Default::default()
            }
        }
        fn start_support(&mut self) -> Result<(), String> {
            self.0.set(self.0.get() + 1);
            Ok(())
        }
    }
    let starts = Rc::new(Cell::new(0));
    let (mut h, _) = harness_with_host(false, IncompleteHost(starts.clone()));
    h.run_steps(6);
    h.get_by_label("IT service").click();
    h.run_steps(6);
    assert_eq!(h.query_all_by_label("Coming soon").count(), 1);
    assert_eq!(h.query_all_by_label("Allow support session").count(), 0);
    assert_eq!(starts.get(), 0);
    h.get_by_label("Close").click();
    h.run_steps(6);
    h.get_by_label("Settings").click();
    h.run_steps(6);
    h.get_by_label("Set up remote support").click();
    h.run_steps(6);
    assert_eq!(h.query_all_by_label("Request support").count(), 0);
}

#[test]
fn setup_buttons_request_the_correct_privacy_panels_and_recheck() {
    use pupster_launcher_core::support::SupportPermission;
    use std::cell::Cell;
    struct SetupHost {
        permissions: Rc<RefCell<Vec<SupportPermission>>>,
        checks: Rc<Cell<usize>>,
    }
    impl Host for SetupHost {
        fn check_support_setup(&mut self) -> Result<(), String> {
            self.checks.set(self.checks.get() + 1);
            Ok(())
        }
        fn open_support_permission(&mut self, permission: SupportPermission) -> Result<(), String> {
            self.permissions.borrow_mut().push(permission);
            Ok(())
        }
    }
    let permissions = Rc::new(RefCell::new(Vec::new()));
    let checks = Rc::new(Cell::new(0));
    let (mut h, _) = harness_with_host(false, SetupHost { permissions: permissions.clone(), checks: checks.clone() });
    h.run();
    h.get_by_label("Remote servicing available").click();
    h.run();
    assert_eq!(checks.get(), 1);
    h.get_by_label("Open Screen Recording settings").click();
    h.run();
    h.get_by_label("Open Accessibility settings").click();
    h.run();
    assert_eq!(*permissions.borrow(), vec![SupportPermission::ScreenRecording, SupportPermission::Accessibility]);
    h.get_by_label("Check setup").click();
    h.run();
    assert_eq!(checks.get(), 2);
    assert_eq!(h.query_all_by_label("Request support").count(), 0);
}
