// Prevents an additional console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    if std::env::args().nth(1).as_deref() == Some(forge_desktop_lib::START_SIDECAR) {
        return forge_desktop_lib::start_sidecar();
    }
    forge_desktop_lib::run()
}
