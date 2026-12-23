//! A window nobody looks at gives its memory back. Windows: WebView2 keeps rendering a minimized
//! window and holds on to its caches unless the app tells it otherwise, so FORGE does: minimized
//! windows count as hidden, and a resting one (minimized, or in the background for a while, see
//! resting.ts) gets the low memory target. Scripts and events go on, so sounds, notifications and
//! running sessions are not affected. The webviews of macOS and Linux do this by themselves.

use tauri::{Runtime, WebviewWindow, Window, WindowEvent};

/// The page asks for its own window: true once it rests, false as soon as it is used again.
#[tauri::command]
pub fn set_window_resting<R: Runtime>(window: WebviewWindow<R>, resting: bool) {
    #[cfg(windows)]
    win::memory_target(&window, resting);
    #[cfg(not(windows))]
    let _ = (window, resting);
}

/// Minimizing and restoring both arrive as a resize.
pub fn on_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    #[cfg(windows)]
    if let WindowEvent::Resized(_) | WindowEvent::Focused(true) = event {
        use tauri::Manager;
        if let Some(w) = window.app_handle().get_webview_window(window.label()) {
            win::set_visible(&w, !window.is_minimized().unwrap_or(false));
        }
    }
    #[cfg(not(windows))]
    let _ = (window, event);
}

#[cfg(windows)]
mod win {
    use tauri::{Runtime, WebviewWindow};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::{Interface, BOOL};

    /// A WebView2 runtime older than the interface (2023) keeps its memory as before.
    pub fn memory_target<R: Runtime>(window: &WebviewWindow<R>, low: bool) {
        let _ = window.with_webview(move |w| unsafe {
            let level = if low { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
            if let Ok(view) = w.controller().CoreWebView2().and_then(|v| v.cast::<ICoreWebView2_19>()) {
                let _ = view.SetMemoryUsageTargetLevel(level);
            }
        });
    }

    /// Resizing sends many events; only a change reaches the webview. The page hears of it as
    /// visibilitychange and then asks for the memory target itself.
    pub fn set_visible<R: Runtime>(window: &WebviewWindow<R>, visible: bool) {
        let _ = window.with_webview(move |w| unsafe {
            let controller = w.controller();
            let mut now = BOOL(1);
            if controller.IsVisible(&mut now).is_ok() && now.as_bool() != visible {
                let _ = controller.SetIsVisible(visible);
            }
        });
    }
}
