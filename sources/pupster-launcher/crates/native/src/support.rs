//! Attended Pupster Mesh adapter. No relay, agent or permission is invented.
//! The approved agent stays a child process, and must end access on stdin EOF.
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{Receiver, sync_channel};
use std::time::{Duration, Instant};

use pupster_launcher_core::support::{
    RATE_NZD_PER_HOUR, SetupCheck, SupportPermission, SupportReadiness, SupportSnapshot, SupportState, TERMS_VERSION,
};
use serde::Deserialize;
use sha2::{Digest, Sha256};

#[derive(Deserialize)]
struct Configuration {
    protocol: u8,
    enabled: bool,
    agent: String,
    sha256: String,
}

#[derive(Deserialize)]
struct AgentEvent {
    event: String,
    protocol: Option<u8>,
    code: Option<String>,
    #[serde(default)]
    service_connected: bool,
    #[serde(default)]
    screen_recording: bool,
    #[serde(default)]
    accessibility: bool,
    #[serde(default)]
    attended_only: bool,
    #[serde(default)]
    stop_on_close: bool,
}

impl AgentEvent {
    fn session_safe(&self) -> bool {
        self.service_connected && self.screen_recording && self.accessibility && self.attended_only && self.stop_on_close
    }
}

pub struct SupportSession {
    root: Option<PathBuf>,
    child: Option<Child>,
    input: Option<ChildStdin>,
    messages: Option<Receiver<Result<AgentEvent, String>>>,
    snapshot: SupportSnapshot,
    started: Option<Instant>,
    authorised: bool,
    readiness: SupportReadiness,
    setup_result: Option<Receiver<SupportReadiness>>,
    checked_at: Option<Instant>,
}

impl Default for SupportSession {
    fn default() -> Self {
        let root = std::env::current_exe().ok().and_then(|p| p.ancestors().find(|p| p.join("suite.json").is_file()).map(Path::to_path_buf));
        Self {
            root,
            child: None,
            input: None,
            messages: None,
            snapshot: SupportSnapshot::default(),
            started: None,
            authorised: false,
            readiness: SupportReadiness::default(),
            setup_result: None,
            checked_at: None,
        }
    }
}

impl SupportSession {
    fn agent(&self) -> Result<PathBuf, String> {
        let root = self.root.as_deref().ok_or("No installed Pupster Suite was found.")?.canonicalize().map_err(|e| e.to_string())?;
        let config = root.join("pupster-support.json");
        let size = std::fs::metadata(&config).map_err(|_| "Pupster Mesh is not configured on this computer.")?.len();
        if size > 16_384 {
            return Err("The Pupster Mesh configuration is too large.".into());
        }
        let config: Configuration = serde_json::from_slice(&std::fs::read(config).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        if !config.enabled || config.protocol != 1 {
            return Err("Pupster Mesh is not enabled or its protocol is unsupported.".into());
        }
        let relative = Path::new(&config.agent);
        if relative.components().any(|c| !matches!(c, std::path::Component::Normal(_))) {
            return Err("Pupster Mesh must be inside this suite.".into());
        }
        let agent = root.join(relative).canonicalize().map_err(|e| e.to_string())?;
        if !agent.starts_with(root.join("Apps")) || !agent.is_file() {
            return Err("Pupster Mesh must be installed under the suite Apps folder.".into());
        }
        if config.sha256.len() != 64 || !config.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("The approved Mesh checksum is missing.".into());
        }
        let mut file = std::fs::File::open(&agent).map_err(|e| e.to_string())?;
        if file.metadata().map_err(|e| e.to_string())?.len() > 512 * 1024 * 1024 {
            return Err("Unexpected Mesh executable size.".into());
        }
        let mut hash = Sha256::new();
        let mut bytes = [0u8; 65_536];
        loop {
            let count = file.read(&mut bytes).map_err(|e| e.to_string())?;
            if count == 0 {
                break;
            }
            hash.update(bytes.get(..count).ok_or("Could not read the Mesh executable.")?);
        }
        if format!("{:x}", hash.finalize()) != config.sha256.to_ascii_lowercase() {
            return Err("Mesh failed its approved executable checksum. Ask Pupster to configure it again.".into());
        }
        Ok(agent)
    }

    pub fn snapshot(&mut self) -> SupportSnapshot {
        self.poll_setup();
        let mut received = Vec::new();
        let mut channel_closed = false;
        if let Some(receiver) = &self.messages {
            for _ in 0..32 {
                match receiver.try_recv() {
                    Ok(message) => received.push(message),
                    Err(std::sync::mpsc::TryRecvError::Empty) => break,
                    Err(std::sync::mpsc::TryRecvError::Disconnected) => {
                        channel_closed = true;
                        break;
                    }
                }
            }
        }
        for message in received {
            match message {
                Ok(event) if event.event == "ready" && event.protocol == Some(1) && event.session_safe() && !self.authorised => {
                    let request = serde_json::json!({"command":"start", "protocol":1, "terms_version":TERMS_VERSION,
                        "rate_nzd_per_hour":RATE_NZD_PER_HOUR, "attended":true, "unattended":false});
                    let result = self
                        .input
                        .as_mut()
                        .ok_or_else(|| "The support connection closed.".to_string())
                        .and_then(|input| writeln!(input, "{request}").and_then(|()| input.flush()).map_err(|e| e.to_string()));
                    if result.is_err() {
                        self.fail();
                        break;
                    }
                    self.authorised = true;
                }
                Ok(event) if self.authorised && event.event == "waiting" => {
                    if event.code.as_ref().is_some_and(|c| c.is_empty() || c.len() > 64 || !c.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
                    {
                        self.fail();
                        break;
                    }
                    self.snapshot.code = event.code;
                    self.snapshot.state = SupportState::Waiting;
                }
                Ok(event) if self.authorised && event.event == "connected" => self.snapshot.state = SupportState::Connected,
                Ok(event) if event.event == "disconnected" => {
                    let _ = self.stop();
                    break;
                }
                _ => {
                    self.fail();
                    break;
                }
            }
        }
        if channel_closed && self.snapshot.active() {
            self.fail();
        }
        let exited = self.child.as_mut().map(|c| c.try_wait());
        if matches!(exited, Some(Ok(Some(_))) | Some(Err(_))) && self.snapshot.active() {
            self.fail();
        }
        if self.started.is_some_and(|t| {
            (!self.authorised && t.elapsed() > Duration::from_secs(30))
                || (self.snapshot.state == SupportState::Waiting && t.elapsed() > Duration::from_secs(15 * 60))
        }) {
            self.fail();
        }
        self.snapshot.clone()
    }

    /// Only called after the user has freshly accepted price, terms and access.
    pub fn start(&mut self) -> Result<(), String> {
        if self.child.is_some() {
            return Err("A support request is already running.".into());
        }
        self.poll_setup();
        if !self.readiness.ready() || self.checked_at.is_none_or(|at| at.elapsed() > Duration::from_secs(5 * 60)) {
            return Err("Check the remote support setup before starting a session.".into());
        }
        let agent = self.agent()?;
        let mut child = Command::new(agent)
            .args(["--launcher-session", "--stdio"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?;
        let Some(output) = child.stdout.take() else {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Pupster Mesh did not provide a session channel.".into());
        };
        self.input = child.stdin.take();
        self.child = Some(child);
        let (sender, receiver) = sync_channel(32);
        // Bound every line and queue; malformed/noisy output ends the session.
        std::thread::spawn(move || {
            let mut output = BufReader::new(output);
            loop {
                let mut line = Vec::new();
                let read = Read::by_ref(&mut output).take(4097).read_until(b'\n', &mut line);
                let item = match read {
                    Ok(0) => break,
                    Ok(_) if line.len() <= 4096 => serde_json::from_slice(&line).map_err(|_| "Invalid Mesh message.".into()),
                    _ => Err("Invalid Mesh session channel.".into()),
                };
                let invalid = item.is_err();
                if sender.try_send(item).is_err() || invalid {
                    break;
                }
            }
        });
        self.messages = Some(receiver);
        self.snapshot = SupportSnapshot { state: SupportState::Waiting, code: None };
        self.started = Some(Instant::now());
        self.authorised = false;
        Ok(())
    }

    pub fn readiness(&mut self) -> SupportReadiness {
        self.poll_setup();
        if self.checked_at.is_some_and(|at| at.elapsed() > Duration::from_secs(5 * 60)) && !self.snapshot.active() {
            self.readiness.checked = false;
        }
        self.readiness.clone()
    }

    /// A diagnostic check cannot receive a start authorisation or remote input.
    pub fn check_setup(&mut self) -> Result<(), String> {
        if self.snapshot.active() {
            return Err("End the current support session before checking its setup.".into());
        }
        if self.setup_result.is_some() {
            return Ok(());
        }
        self.readiness.checking = true;
        let root = self.root.clone();
        let (sender, receiver) = sync_channel(1);
        std::thread::spawn(move || {
            let result = Self::inspect_setup(root);
            let _ = sender.send(result);
        });
        self.setup_result = Some(receiver);
        Ok(())
    }

    fn poll_setup(&mut self) {
        let result = self.setup_result.as_ref().map(|r| r.try_recv());
        match result {
            Some(Ok(readiness)) => {
                self.readiness = readiness;
                self.setup_result = None;
                self.checked_at = Some(Instant::now());
                if !self.snapshot.active() {
                    self.snapshot.state = if self.readiness.ready() { SupportState::Ready } else { SupportState::Unavailable };
                }
            }
            Some(Err(std::sync::mpsc::TryRecvError::Disconnected)) => {
                self.setup_result = None;
                self.readiness = SupportReadiness { checked: true, agent: SetupCheck::NeedsAttention, ..Default::default() };
                self.checked_at = Some(Instant::now());
                if !self.snapshot.active() {
                    self.snapshot.state = SupportState::Unavailable;
                }
            }
            _ => {}
        }
    }

    fn inspect_setup(root: Option<PathBuf>) -> SupportReadiness {
        let existing_service = cfg!(target_os = "macos") && Path::new("/usr/local/mesh_services/meshagent/meshagent").is_file();
        let mut result = SupportReadiness { checked: true, existing_service, ..Default::default() };
        let mut checker = Self::default();
        checker.root = root;
        let agent = match checker.agent() {
            Ok(agent) => agent,
            Err(_) => {
                result.agent = SetupCheck::NeedsAttention;
                return result;
            }
        };
        result.agent = SetupCheck::Ready;
        let Ok(event) = diagnostic(&agent) else {
            result.attended = SetupCheck::NeedsAttention;
            return result;
        };
        let check = |passed| if passed { SetupCheck::Ready } else { SetupCheck::NeedsAttention };
        result.connection = check(event.service_connected);
        result.screen = check(event.screen_recording);
        result.control = check(event.accessibility);
        result.attended = check(event.attended_only && event.stop_on_close);
        result
    }

    pub fn reveal_agent(&self) -> Result<(), String> {
        let agent = self.agent()?;
        #[cfg(target_os = "macos")]
        {
            let status = Command::new("/usr/bin/open").arg("-R").arg(agent).status().map_err(|e| e.to_string())?;
            if status.success() { Ok(()) } else { Err("Could not show the support app in Finder.".into()) }
        }
        #[cfg(not(target_os = "macos"))]
        {
            let _ = agent;
            Err("Show support app is available on macOS.".into())
        }
    }

    /// Close the consent pipe and kill only the exact child started here.
    pub fn stop(&mut self) -> Result<(), String> {
        self.input.take();
        if let Some(child) = self.child.as_mut() {
            match child.try_wait() {
                Ok(Some(_)) => {}
                Ok(None) => {
                    if let Err(e) = child.kill() {
                        self.snapshot.state = SupportState::StopFailed;
                        return Err(format!("Could not stop Pupster Mesh: {e}. Disconnect from the network to end access."));
                    }
                    if let Err(e) = child.wait() {
                        self.snapshot.state = SupportState::StopFailed;
                        return Err(e.to_string());
                    }
                }
                Err(e) => {
                    self.snapshot.state = SupportState::StopFailed;
                    return Err(e.to_string());
                }
            }
        }
        self.child = None;
        self.messages = None;
        self.started = None;
        self.authorised = false;
        self.snapshot = SupportSnapshot { state: SupportState::Stopped, code: None };
        Ok(())
    }

    fn fail(&mut self) {
        if self.stop().is_ok() {
            self.snapshot.state = SupportState::Failed;
            self.readiness.checked = false;
            self.checked_at = None;
        }
    }
}

fn diagnostic(agent: &Path) -> Result<AgentEvent, String> {
    let mut child = Command::new(agent)
        .args(["--launcher-check", "--stdio"])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| e.to_string())?;
    let Some(output) = child.stdout.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return Err("The support setup check has no result channel.".into());
    };
    let (sender, receiver) = sync_channel(1);
    std::thread::spawn(move || {
        let mut line = Vec::new();
        let read = Read::by_ref(&mut BufReader::new(output)).take(4097).read_until(b'\n', &mut line);
        let event = match read {
            Ok(1..) if line.len() <= 4096 => serde_json::from_slice::<AgentEvent>(&line).map_err(|e| e.to_string()),
            _ => Err("The support setup result is invalid.".into()),
        };
        let _ = sender.send(event);
    });
    let result = receiver.recv_timeout(Duration::from_secs(8)).map_err(|_| "The support setup check did not answer.".to_string());
    // Diagnostics are one-shot, receive no consent message and never stay running.
    let termination = match child.try_wait() {
        Ok(Some(_)) => Ok(()),
        Ok(None) => child.kill().and_then(|()| child.wait().map(|_| ())),
        Err(e) => Err(e),
    };
    termination.map_err(|e| e.to_string())?;
    let event = result??;
    if event.event != "diagnostics" || event.protocol != Some(1) {
        return Err("The support app needs a compatible setup check.".into());
    }
    Ok(event)
}

pub fn open_permission(permission: SupportPermission) -> Result<(), String> {
    let url = match permission {
        SupportPermission::ScreenRecording => "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
        SupportPermission::Accessibility => "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
    };
    #[cfg(target_os = "macos")]
    {
        let status = Command::new("/usr/bin/open").arg(url).status().map_err(|e| e.to_string())?;
        if status.success() { Ok(()) } else { Err("Could not open the requested privacy settings.".into()) }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = url;
        Err("These permission settings are available on macOS.".into())
    }
}

impl Drop for SupportSession {
    fn drop(&mut self) {
        let _ = self.stop();
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    fn session(root: &Path) -> SupportSession {
        let mut session = SupportSession::default();
        session.root = Some(root.into());
        session
    }

    fn complete_check(s: &mut SupportSession) -> SupportReadiness {
        s.check_setup().unwrap();
        let deadline = Instant::now() + Duration::from_secs(10);
        while s.readiness().checking && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        s.readiness()
    }

    #[cfg(unix)]
    fn test_agent(screen: bool, connection: bool, fresh_screen: bool) -> String {
        let fields = |screen, connected| {
            format!(
                "\"protocol\":1,\"service_connected\":{connected},\"screen_recording\":{screen},\"accessibility\":true,\"attended_only\":true,\"stop_on_close\":true"
            )
        };
        format!(
            "#!/bin/sh\nif [ \"$1\" = '--launcher-check' ]; then\nprintf '%s\\n' '{{\"event\":\"diagnostics\",{}}}'\nexit 0\nfi\nprintf '%s\\n' '{{\"event\":\"ready\",{}}}'\nread -r request\nprintf '%s\\n' '{{\"event\":\"connected\"}}'\nwhile read -r ignored; do :; done\n",
            fields(screen, connection),
            fields(fresh_screen, connection)
        )
    }

    #[test]
    fn missing_configuration_never_grants_access() {
        let root = tempfile::tempdir().unwrap();
        let mut s = session(root.path());
        assert_eq!(s.snapshot().state, SupportState::Unavailable);
        assert!(s.start().is_err());
        assert!(s.child.is_none());
    }

    #[cfg(unix)]
    fn configured(root: &Path, script: &str) -> SupportSession {
        use std::os::unix::fs::PermissionsExt;
        std::fs::create_dir_all(root.join("Apps")).unwrap();
        let path = root.join("Apps/mesh-test-agent");
        std::fs::write(&path, script).unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o700)).unwrap();
        let hash = format!("{:x}", Sha256::digest(script.as_bytes()));
        std::fs::write(
            root.join("pupster-support.json"),
            serde_json::json!({
                "protocol":1, "enabled":true, "agent":"Apps/mesh-test-agent", "sha256":hash
            })
            .to_string(),
        )
        .unwrap();
        session(root)
    }

    #[test]
    #[cfg(unix)]
    fn a_verified_agent_needs_a_handshake_and_stop_ends_the_exact_child() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), &test_agent(true, true, true));
        assert!(complete_check(&mut s).ready());
        assert_eq!(s.snapshot().state, SupportState::Ready);
        assert!(s.child.is_none());
        s.start().unwrap();
        assert_eq!(s.snapshot.state, SupportState::Waiting);
        let deadline = Instant::now() + Duration::from_secs(5);
        while s.snapshot().state != SupportState::Connected && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(s.snapshot().state, SupportState::Connected);
        s.stop().unwrap();
        assert!(s.child.is_none());
        assert_eq!(s.snapshot().state, SupportState::Stopped);
        assert!(!s.authorised);
    }

    #[test]
    #[cfg(unix)]
    fn a_modified_agent_is_rejected_before_execution() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), &test_agent(true, true, true));
        assert!(complete_check(&mut s).ready());
        std::fs::write(root.path().join("Apps/mesh-test-agent"), "changed").unwrap();
        assert!(s.start().is_err());
        assert!(s.child.is_none());
    }

    #[test]
    #[cfg(unix)]
    fn setup_checks_never_authorise_a_session_and_missing_permissions_block_start() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), &test_agent(false, true, false));
        let readiness = complete_check(&mut s);
        assert_eq!(readiness.agent, SetupCheck::Ready);
        assert_eq!(readiness.screen, SetupCheck::NeedsAttention);
        assert!(!readiness.ready());
        assert!(s.start().is_err());
        assert!(s.child.is_none());
        assert!(!s.authorised);
    }

    #[test]
    #[cfg(unix)]
    fn unreachable_service_cannot_be_shown_as_ready() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), &test_agent(true, false, true));
        let readiness = complete_check(&mut s);
        assert_eq!(readiness.connection, SetupCheck::NeedsAttention);
        assert!(!readiness.ready());
        assert!(s.start().is_err());
    }

    #[test]
    #[cfg(unix)]
    fn permission_revoked_after_setup_is_checked_again_before_authorisation() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), &test_agent(true, true, false));
        assert!(complete_check(&mut s).ready());
        s.start().unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        while s.snapshot().state == SupportState::Waiting && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(s.snapshot().state, SupportState::Failed);
        assert!(!s.authorised);
        assert!(s.child.is_none());
    }

    #[test]
    #[cfg(unix)]
    fn an_old_agent_without_diagnostics_never_receives_a_start_command() {
        let root = tempfile::tempdir().unwrap();
        let mut s = configured(root.path(), "#!/bin/sh\nprintf '%s\\n' '{\"event\":\"ready\",\"protocol\":1}'\n");
        let readiness = complete_check(&mut s);
        assert_eq!(readiness.agent, SetupCheck::Ready);
        assert_eq!(readiness.attended, SetupCheck::NeedsAttention);
        assert!(!readiness.ready());
        assert!(s.start().is_err());
        assert!(!s.authorised);
    }
}
