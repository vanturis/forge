mod chat_windows;
mod i18n;
mod job;
mod mic;
mod proc;
mod resting;
mod shell_env;
mod sidecar;
mod terminal;
mod transparency;
mod update;

use chat_windows::ChatWindows;
use i18n::tr;
use sidecar::Sidecar;
use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use terminal::{OpenRequest, Terminals};

/// Upper bound for one protocol line from the UI. Prompts are capped at 2M chars in the protocol (at
/// most 6 MB of UTF-8, more with JSON escapes); pasted files travel in chunks of 1 MB (attachments.upload).
const MAX_LINE_BYTES: usize = 16 * 1024 * 1024;

// Commands without `async` run on the main thread. The ones below only queue data or do short
// system calls; everything that can wait on a process or a pipe runs elsewhere.

#[tauri::command]
fn sidecar_send(line: String, state: tauri::State<'_, Sidecar>) -> Result<(), String> {
    if line.len() > MAX_LINE_BYTES {
        return Err(tr!("Message too large", "Nachricht zu groß"));
    }
    if line.contains('\n') {
        return Err(tr!("Invalid message", "Ungültige Nachricht"));
    }
    state.send(&line)
}

#[tauri::command]
fn sidecar_status(state: tauri::State<'_, Sidecar>) -> bool {
    state.is_running()
}

#[derive(serde::Serialize)]
struct SidecarInfo {
    /// from another version than this window: it went on through an update
    outdated: bool,
    protocol: String,
}

/// The running sidecar compared with this window; None until it has said hello.
#[tauri::command]
fn sidecar_info(app: tauri::AppHandle, state: tauri::State<'_, Sidecar>) -> Option<SidecarInfo> {
    let hello = state.hello()?;
    Some(SidecarInfo { outdated: hello.version != app.package_info().version.to_string(), protocol: hello.protocol })
}

/// A path clicked in a chat, shown in Explorer: a folder opens, a file is only selected in its folder.
/// Never handed to its default program, so a path in a message cannot start anything. Async: the
/// disk check can wait on a slow or network drive.
#[tauri::command]
async fn show_in_explorer(app: tauri::AppHandle, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let p = std::path::PathBuf::from(&path);
    if path.len() > 4096 || !p.is_absolute() {
        return Err(tr!("Not a valid path", "Kein gültiger Pfad"));
    }
    if p.is_dir() {
        app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
    } else if p.exists() {
        app.opener().reveal_item_in_dir(&p).map_err(|e| e.to_string())
    } else {
        Err(tr!("Path not found", "Pfad nicht gefunden"))
    }
}

/// Shutdown waits up to the grace period, so the restart runs off the main thread.
#[tauri::command]
async fn sidecar_restart(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Sidecar>();
        state.shutdown();
        state.start(&app)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Installs a downloaded update (full installer or small patch, see update.rs). Terminals and
/// sidecar end cleanly first; the installer or the swap script is started by the shell, not by the
/// sidecar, because the sidecar's job object would end it together with FORGE.
///
/// keep_sessions: sessions are working and must not stop. Then only the window restarts and the running
/// sidecar goes on, which takes a small update whose window speaks the same protocol. Anything else
/// installs nothing and returns false.
#[tauri::command]
async fn install_update(app: tauri::AppHandle, path: String, keep_sessions: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let plan = update::prepare(&path)?;
        if keep_sessions {
            let running = app.state::<Sidecar>().hello().map(|h| h.protocol).filter(|p| !p.is_empty());
            if running.is_none() || plan.protocol() != running.as_deref() {
                return Ok(false);
            }
            update::launch(plan)?;
            app.state::<Terminals>().shutdown();
            app.state::<Sidecar>().detach();
            app.exit(0);
            return Ok(true);
        }
        app.state::<Terminals>().shutdown();
        app.state::<Sidecar>().shutdown();
        if let Err(e) = update::launch(plan) {
            // Installer or script blocked (antivirus, quarantine): FORGE goes on, and needs its sidecar for that.
            let _ = app.state::<Sidecar>().start(&app);
            return Err(e);
        }
        app.exit(0);
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Serialize)]
struct InstallCheck {
    release: bool,
    missing: Vec<&'static str>,
}

/// What the runtime folder of a release build misses. For the start screen when the sidecar does not
/// run; with a running sidecar the UI asks it (app.installState), which also compares versions.
#[tauri::command(async)]
fn install_check(app: tauri::AppHandle) -> InstallCheck {
    let release = !cfg!(debug_assertions);
    let missing = if release { update::runtime_gaps(sidecar::runtime_dir(&app).as_deref()) } else { Vec::new() };
    InstallCheck { release, missing }
}

#[tauri::command(async)]
fn term_open(
    app: tauri::AppHandle,
    state: tauri::State<'_, Terminals>,
    cwd: String,
    cols: u16,
    rows: u16,
    program: String,
    claude_path: Option<String>,
) -> Result<u32, String> {
    state.open(&app, sidecar::runtime_dir(&app), OpenRequest { cwd, cols, rows, program, claude_path })
}

#[tauri::command]
fn term_write(state: tauri::State<'_, Terminals>, id: u32, data: String) -> Result<(), String> {
    state.write(id, &data)
}

#[tauri::command]
fn term_resize(state: tauri::State<'_, Terminals>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    state.resize(id, cols, rows)
}

#[tauri::command]
fn term_close(state: tauri::State<'_, Terminals>, id: u32) {
    state.close(id)
}

#[cfg(windows)]
pub use sidecar::{start_sidecar, START_SIDECAR};

pub fn run() {
    // Before Tauri starts any thread; the sidecar and the terminals inherit the variables.
    #[cfg(unix)]
    shell_env::apply();
    // On macOS Tauri's default menu stays until the UI sets FORGE's own (AppMenu.tsx); both carry the
    // Edit menu, without which Cmd+C/V/X/A/Z do nothing in the webview.
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .manage(Sidecar::default())
        .manage(Terminals::default())
        .manage(ChatWindows::default())
        .invoke_handler(tauri::generate_handler![
            i18n::set_language,
            sidecar_send,
            sidecar_status,
            sidecar_info,
            sidecar_restart,
            install_update,
            install_check,
            show_in_explorer,
            term_open,
            term_write,
            term_resize,
            term_close,
            chat_windows::open_chat_window,
            chat_windows::close_chat_window,
            chat_windows::chat_windows,
            chat_windows::update_chat_window,
            chat_windows::reattach_chat_window,
            chat_windows::set_always_on_top,
            chat_windows::chat_window_on_top,
            chat_windows::show_main_window,
            mic::mic_access,
            mic::mic_settings,
            resting::set_window_resting,
            transparency::transparency_supported,
            transparency::set_window_transparency
        ])
        .on_window_event(|window, event| {
            resting::on_window_event(window, event);
            if let WindowEvent::Destroyed = event {
                let app = window.app_handle();
                // Chat windows belong to the main window: closing it quits FORGE as before.
                if window.label() == chat_windows::MAIN {
                    app.exit(0);
                } else if window.label().starts_with(chat_windows::PREFIX) {
                    app.state::<ChatWindows>().forget(app, window.label());
                    let _ = app.state::<Sidecar>().send(&chat_windows::unfocused_line(window.label()));
                }
            }
        })
        .setup(|app| {
            let handle = app.handle().clone();
            // Without a handler the plugin does not even watch for clicks on its notifications.
            let on_click = handle.clone();
            let _ = app.notification().on_action(move |performed| {
                if performed.action_id() != "tap" {
                    return;
                }
                let extra = performed.notification().map(|n| n.extra());
                let field = |key: &str| extra.and_then(|e| e.get(key)).and_then(|v| v.as_str()).map(str::to_owned);
                let (project, session) = (field("projectId"), field("sessionId"));
                let app = on_click.clone();
                // The handler runs on a notification thread; windows are moved on the main thread.
                let _ = on_click.run_on_main_thread(move || match (project, session) {
                    (Some(p), Some(s)) => chat_windows::open_session(&app, &p, &s),
                    _ => chat_windows::show_main(&app),
                });
            });
            i18n::load(&handle);
            // Windows: FORGE draws its own title bar (TitleBar.tsx), so the main window has no native frame.
            // Resizing at the edges and the rounded corners of Windows 11 stay (tauri keeps both for frameless windows).
            #[cfg(windows)]
            if let Some(main) = app.get_webview_window(chat_windows::MAIN) {
                let _ = main.set_decorations(false);
                transparency::prepare(&main);
            }
            #[cfg(target_os = "linux")]
            if let Some(main) = app.get_webview_window(chat_windows::MAIN) {
                mic::allow_in(&main);
            }
            if let Err(e) = app.state::<Sidecar>().start(&handle) {
                eprintln!("[forge] sidecar start failed: {e}");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building FORGE");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            handle.state::<Terminals>().shutdown();
            handle.state::<Sidecar>().shutdown();
        }
    });
}
