//! Session state shared with desktop hosts; never persisted as authorisation.
pub const TERMS_VERSION: &str = "2026-10-18";
pub const RATE_NZD_PER_HOUR: u16 = 200;

/// Setup results are observations, never stored permission to start a session.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SetupCheck {
    #[default]
    NotChecked,
    Ready,
    NeedsAttention,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SupportReadiness {
    pub checked: bool,
    pub checking: bool,
    pub agent: SetupCheck,
    pub connection: SetupCheck,
    pub screen: SetupCheck,
    pub control: SetupCheck,
    pub attended: SetupCheck,
    /// An older, separately installed service is not a launcher-managed session.
    pub existing_service: bool,
}

impl SupportReadiness {
    pub fn ready(&self) -> bool {
        self.checked
            && !self.checking
            && [self.agent, self.connection, self.screen, self.control, self.attended].into_iter().all(|c| c == SetupCheck::Ready)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SupportPermission {
    ScreenRecording,
    Accessibility,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SupportState {
    #[default]
    Unavailable,
    Ready,
    Waiting,
    Connected,
    Stopped,
    Failed,
    StopFailed,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SupportSnapshot {
    pub state: SupportState,
    pub code: Option<String>,
}

impl SupportSnapshot {
    pub fn active(&self) -> bool {
        matches!(self.state, SupportState::Waiting | SupportState::Connected | SupportState::StopFailed)
    }
}
