use super::*;

/// For resuming; starting playback focuses Sober by itself.
#[tauri::command]
pub async fn focus_sober() -> Result<(), String> {
    run_blocking(crate::core::sober_focus::focus_sober).await
}

#[tauri::command]
pub async fn refresh_sober_focus() -> Result<(), String> {
    run_blocking(crate::core::sober_focus::refresh_sober_focus).await
}

/// Labels in `HotkeyAction::ALL` order.
/// Plasma's on-screen display (the popup used for system volume). It shows over
/// a fullscreen game and replaces itself instead of stacking. Windows has no
/// such popup for programs, so HuMidi draws its own.
#[tauri::command]
pub async fn show_osd<R: tauri::Runtime>(app: tauri::AppHandle<R>, icon: String, text: String) -> Result<(), String> {
    #[cfg(windows)]
    let _ = icon;
    #[cfg(windows)]
    return windows_osd(&app, &text).map_err(|e| format!("Cannot show the popup: {e}"));
    #[cfg(not(windows))]
    let _ = app;
    #[cfg(not(windows))]
    run_blocking(move || {
        if cfg!(target_os = "linux") {
            crate::core::host::command("busctl")
                .args(["--user", "--timeout=2", "call", "org.kde.plasmashell", "/org/kde/osdService"])
                .args(["org.kde.osdService", "showText", "ss", &icon, &text])
                .output()
                .map_err(|e| format!("Cannot run busctl: {e}"))?;
        }
        Ok(())
    })
    .await
}

/// A small window that never takes the focus, reused for every message.
#[cfg(windows)]
fn windows_osd<R: tauri::Runtime>(app: &tauri::AppHandle<R>, text: &str) -> tauri::Result<()> {
    use std::sync::atomic::{AtomicU64, Ordering};
    use tauri::{Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

    const WIDTH: f64 = 360.0;
    const HEIGHT: f64 = 56.0;
    static LATEST: AtomicU64 = AtomicU64::new(0);

    let message = serde_json::to_string(text)?;
    let window = match app.get_webview_window("osd") {
        Some(window) => {
            window.eval(format!("show({message})"))?;
            window
        }
        None => {
            let window = WebviewWindowBuilder::new(app, "osd", WebviewUrl::App("osd.html".into()))
                .initialization_script(format!("window.__osdText = {message};"))
                .inner_size(WIDTH, HEIGHT)
                .decorations(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(false)
                .focusable(false)
                .visible(false)
                .build()?;
            window.set_ignore_cursor_events(true)?;
            window
        }
    };
    if let Some(monitor) = window.primary_monitor()? {
        let (screen, origin, scale) = (monitor.size(), monitor.position(), monitor.scale_factor());
        let x = origin.x + (screen.width as i32 - (WIDTH * scale) as i32) / 2;
        let y = origin.y + screen.height as i32 - ((HEIGHT + 120.0) * scale) as i32;
        window.set_position(PhysicalPosition::new(x, y))?;
    }
    window.show()?;
    let turn = LATEST.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(1500));
        // A newer message keeps the window up.
        if LATEST.load(Ordering::SeqCst) == turn {
            let _ = window.hide();
        }
    });
    Ok(())
}
