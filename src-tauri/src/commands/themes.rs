use std::path::Path;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn get_themes_file(state: State<AppState>) -> Result<String, String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    Ok(theme_manager.themes_file().to_string_lossy().to_string())
}

#[tauri::command]
pub fn set_themes_dir(state: State<AppState>, path: String) -> Result<String, String> {
    let mut theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    theme_manager.set_themes_dir(std::path::PathBuf::from(path));
    Ok(theme_manager.themes_file().to_string_lossy().to_string())
}

#[tauri::command]
pub fn get_active_theme_name(state: State<AppState>) -> Result<Option<String>, String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    Ok(theme_manager.get_active_name())
}

#[tauri::command]
pub fn set_active_theme_name(state: State<AppState>, name: String) -> Result<(), String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    theme_manager.set_active_name(&name);
    Ok(())
}

#[tauri::command]
pub fn get_custom_themes(
    state: State<AppState>,
) -> Result<Vec<crate::managers::theme_manager::ThemeColors>, String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    Ok(theme_manager.custom_themes())
}

#[tauri::command]
pub fn save_custom_theme(
    state: State<AppState>,
    theme: crate::managers::theme_manager::ThemeColors,
) -> Result<(), String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    theme_manager.save_custom(theme);
    Ok(())
}

#[tauri::command]
pub fn delete_custom_theme(state: State<AppState>, name: String) -> Result<(), String> {
    let theme_manager = state.theme_manager.lock().map_err(|e| e.to_string())?;
    theme_manager.delete_custom(&name);
    Ok(())
}

#[tauri::command]
pub fn export_theme_file(
    path: String,
    theme: crate::managers::theme_manager::ThemeColors,
) -> Result<(), String> {
    let serialized = serde_json::to_string_pretty(&theme).map_err(|e| e.to_string())?;
    std::fs::write(&path, serialized).map_err(|e| e.to_string())
}

pub fn write_text_file_logic(path: &Path, contents: &str) -> Result<(), String> {
    std::fs::write(path, contents).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> Result<(), String> {
    write_text_file_logic(Path::new(&path), &contents)
}

pub(crate) const BYTES_PER_MIB: usize = 1024 * 1024;

pub const MAX_IMAGE_BYTES: usize = 2 * BYTES_PER_MIB;

pub(crate) fn image_mime(path: &Path) -> Option<&'static str> {
    let extension = path.extension()?.to_str()?.to_ascii_lowercase();
    match extension.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "svg" => Some("image/svg+xml"),
        _ => None,
    }
}

pub fn read_image_data_url_logic(path: &Path) -> Result<String, String> {
    image_data_url(path, MAX_IMAGE_BYTES)
}

/// Covers are shrunk by the window before they are kept, so photos are fine.
const MAX_COVER_BYTES: usize = 16 * BYTES_PER_MIB;

#[tauri::command]
pub fn read_cover_image(path: String) -> Result<String, String> {
    image_data_url(Path::new(&path), MAX_COVER_BYTES)
}

fn image_data_url(path: &Path, limit: usize) -> Result<String, String> {
    use base64::Engine;
    let mime = image_mime(path).ok_or_else(|| "That file is not a supported image.".to_string())?;
    let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
    if bytes.len() > limit {
        return Err("That image is too large.".to_string());
    }
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
pub fn read_image_data_url(path: String) -> Result<String, String> {
    read_image_data_url_logic(Path::new(&path))
}

#[tauri::command]
pub fn import_theme_file(
    path: String,
) -> Result<crate::managers::theme_manager::ThemeColors, String> {
    let contents = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&contents).map_err(|e| e.to_string())
}
