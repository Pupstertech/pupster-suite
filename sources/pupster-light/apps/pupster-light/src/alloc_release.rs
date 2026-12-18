//! Give memory the system allocator keeps after frees back to the system
//! ([`pupster_light_engine::memory::set_release_hook`]). The platform call lives in
//! `pupster-light-sysmem`, the workspace's only crate allowed `unsafe`.

/// Install the hook.
pub fn install() {
    pupster_light_engine::memory::set_release_hook(release);
}

fn release() {
    let _ = pupster_light_sysmem::release_free_memory();
}
