//! Running programs of the host system, and the Linux setup the window needs.

use std::process::Command;

/// What an AppImage sets for its own bundled libraries. A host program that
/// inherits these may load the wrong ones and fail to start.
const APPIMAGE_VARS: &[&str] = &[
    "LD_LIBRARY_PATH",
    "QT_PLUGIN_PATH",
    "GTK_PATH",
    "GTK_EXE_PREFIX",
    "GTK_DATA_PREFIX",
    "GTK_IM_MODULE_FILE",
    "GDK_PIXBUF_MODULE_FILE",
    "GIO_MODULE_DIR",
    "GSETTINGS_SCHEMA_DIR",
    "PYTHONHOME",
    "PYTHONPATH",
];

pub fn command(program: &str) -> Command {
    let mut command = Command::new(program);
    // HuMidi may run under GDK_BACKEND=x11; the other program picks its own.
    command.env_remove("GDK_BACKEND");
    if std::env::var_os("APPIMAGE").is_some() {
        for name in APPIMAGE_VARS {
            command.env_remove(name);
        }
    }
    command
}

/// WebKitGTK can show a black window on the NVIDIA driver under Wayland. Set
/// the known workarounds there, unless the user has chosen values already.
/// Call before the window is created.
pub fn prepare_webview() {
    if !cfg!(target_os = "linux") || !std::path::Path::new("/proc/driver/nvidia/version").exists() {
        return;
    }
    for (name, value) in [("WEBKIT_DISABLE_DMABUF_RENDERER", "1"), ("GDK_BACKEND", "x11")] {
        if std::env::var_os(name).is_none() {
            std::env::set_var(name, value);
        }
    }
}
