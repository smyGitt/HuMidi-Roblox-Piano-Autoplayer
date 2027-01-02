//! Brings the game window to the front: Roblox on Windows, Sober on KDE. A Wayland client may not
//! activate another program's window, so KWin is asked to do it with a script.

use std::sync::Mutex;
use std::time::Duration;

#[cfg_attr(windows, allow(dead_code))]
const FOCUS_SCRIPT: &str = r#"
const windows = workspace.windowList ? workspace.windowList() : workspace.clientList();
const sober = windows.find((w) => String(w.resourceClass).toLowerCase().includes("sober"));
if (sober) {
    sober.minimized = false;
    workspace.activeWindow = sober;
} else {
    print("humidi: no Sober window found");
}
"#;

/// Sober can stop accepting text after a song has been typed into it, until it
/// loses and regains the focus. This hands the focus to the desktop and back,
/// and does nothing unless Sober is the window in use.
const REFRESH_SCRIPT: &str = r#"
const isSober = (w) => !!w && String(w.resourceClass).toLowerCase().includes("sober");
const sober = workspace.activeWindow;
if (isSober(sober)) {
    const windows = workspace.windowList();
    const desktop = windows.find((w) => w.desktopWindow);
    if (desktop) {
        const timer = new QTimer();
        timer.singleShot = true;
        timer.timeout.connect(() => { workspace.activeWindow = sober; });
        workspace.activeWindow = desktop;
        timer.start(150);
    } else {
        print("humidi: no desktop window to hand the focus to");
    }
}
"#;

/// One script at a time, so that a refresh and a focus do not cross.
static RUNNING: Mutex<()> = Mutex::new(());

fn scripting(method: &str, args: &[&str]) -> Result<(), String> {
    let output = crate::core::host::command("busctl")
        .args(["--user", "--timeout=2", "call", "org.kde.KWin", "/Scripting"])
        .args(["org.kde.kwin.Scripting", method])
        .args(args)
        .output()
        .map_err(|e| format!("Cannot run busctl: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(format!("KWin {method} failed: {}", String::from_utf8_lossy(&output.stderr).trim()))
    }
}

fn run_script(name: &str, script: &str) -> Result<(), String> {
    if !cfg!(target_os = "linux") {
        return Ok(());
    }
    let _busy = RUNNING.lock().map_err(|e| e.to_string())?;
    let dir = std::env::var_os("XDG_RUNTIME_DIR").map_or_else(std::env::temp_dir, Into::into);
    let path = dir.join(format!("{name}.js"));
    std::fs::write(&path, script).map_err(|e| format!("Cannot write the KWin script: {e}"))?;
    let path = path.to_str().ok_or("The script path is not valid text.")?;
    // A copy left over from an interrupted run would make loading fail.
    let _ = scripting("unloadScript", &["s", name]);
    scripting("loadScript", &["ss", path, name])?;
    let started = scripting("start", &[]);
    // KWin runs the script, and moves the focus, after `start` returns.
    std::thread::sleep(Duration::from_millis(300));
    let _ = scripting("unloadScript", &["s", name]);
    started
}

pub fn focus_sober() -> Result<(), String> {
    #[cfg(windows)]
    return crate::core::win_desktop::focus_roblox();
    #[cfg(not(windows))]
    run_script("humidi-focus-sober", FOCUS_SCRIPT)
}

pub fn refresh_sober_focus() -> Result<(), String> {
    run_script("humidi-refresh-sober", REFRESH_SCRIPT)
}
