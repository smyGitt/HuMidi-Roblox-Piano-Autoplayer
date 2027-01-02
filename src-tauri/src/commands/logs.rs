use tauri::Manager;

use crate::core::logfile::{self, Level};

/// Lines the interface shows in its own log.
#[tauri::command]
pub fn write_log(level: String, message: String) {
    logfile::write(Level::parse(&level), &message);
}

#[tauri::command]
pub fn get_log_dir<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<String, String> {
    let dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().to_string())
}
