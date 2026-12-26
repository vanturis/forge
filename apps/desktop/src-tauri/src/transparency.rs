//! Setting "Transparenz": the desktop shows blurred through the background of the window (Windows
//! acrylic), while text and controls stay solid. The windows are created transparent on Windows
//! (tauri.windows.conf.json); whether anything shows through is up to the page, which paints its
//! backdrop solid or translucent. This module switches the blur behind it on and off.
//!
//! Only on Windows 11 22H2 and newer: before that, acrylic makes moving and resizing a window lag.
//! There, and on macOS and Linux, windows are solid.

use tauri::{Runtime, WebviewWindow};

#[cfg(windows)]
fn supported() -> bool {
    windows_version::OsVersion::current().build >= 22621
}

#[cfg(not(windows))]
fn supported() -> bool {
    false
}

/// Whether this system can show the blurred backdrop; the UI offers the setting only then.
#[tauri::command]
pub fn transparency_supported() -> bool {
    supported()
}

/// Switches the blur behind the calling window on or off. Every window asks for itself once it has
/// the settings.
#[tauri::command]
pub fn set_window_transparency<R: Runtime>(window: WebviewWindow<R>, on: bool) {
    if supported() {
        blur(&window, on);
    }
}

/// A new window is transparent before its page has painted anything. With the blur it shows a dark
/// material from the first frame (the page clears it again if the setting is off); where the system
/// cannot blur, the window gets a solid background instead and stays that way.
pub fn prepare<R: Runtime>(window: &WebviewWindow<R>) {
    if supported() {
        blur(window, true);
    } else {
        #[cfg(windows)]
        let _ = window.set_background_color(Some(tauri::window::Color(11, 11, 12, 255)));
    }
}

fn blur<R: Runtime>(window: &WebviewWindow<R>, on: bool) {
    #[cfg(windows)]
    {
        use tauri::window::{Effect, EffectsBuilder};
        let _ = window.set_effects(on.then(|| EffectsBuilder::new().effect(Effect::Acrylic).build()));
        let w = window.clone();
        // Subclassing works only on the thread of the window; chat windows are prepared from another one.
        let _ = window.run_on_main_thread(move || {
            if let Ok(hwnd) = w.hwnd() {
                unfocused::keep_blur(hwnd.0, on);
            }
        });
    }
    #[cfg(not(windows))]
    let _ = (window, on);
}

/// Windows replaces acrylic with a plain grey as soon as a window is inactive. What counts is the
/// state of its frame, not the focus: with the frame kept active the blur stays, as in Windows
/// Terminal. tao still sees the real message first, so focus events stay right.
#[cfg(windows)]
mod unfocused {
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
    use windows_sys::Win32::UI::WindowsAndMessaging::{DefWindowProcW, WM_NCACTIVATE, WM_NCDESTROY};

    const ID: usize = 0x464F_5247;

    pub fn keep_blur(hwnd: HWND, on: bool) {
        unsafe {
            if on {
                SetWindowSubclass(hwnd, Some(proc), ID, 0);
                // The window may be in the background right now.
                activate_frame(hwnd);
            } else {
                RemoveWindowSubclass(hwnd, Some(proc), ID);
            }
        }
    }

    /// -1: only the state changes, Windows draws no frame of its own.
    unsafe fn activate_frame(hwnd: HWND) {
        DefWindowProcW(hwnd, WM_NCACTIVATE, 1, -1);
    }

    unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, _id: usize, _data: usize) -> LRESULT {
        if msg == WM_NCDESTROY {
            RemoveWindowSubclass(hwnd, Some(proc), ID);
        }
        let result = DefSubclassProc(hwnd, msg, wparam, lparam);
        if msg == WM_NCACTIVATE && wparam == 0 {
            activate_frame(hwnd);
        }
        result
    }
}
