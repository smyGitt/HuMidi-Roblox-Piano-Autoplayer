use serde_json::Value;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub fn set_save_dir(state: State<AppState>, path: String) -> Result<(), String> {
    let mut config_manager = state.config_manager.lock().map_err(|e| e.to_string())?;
    config_manager.set_save_dir(std::path::PathBuf::from(path));
    let app_config = state.app_config.lock().map_err(|e| e.to_string())?;
    config_manager.save(&app_config);
    Ok(())
}

#[tauri::command]
pub fn get_save_dir(state: State<AppState>) -> Result<String, String> {
    let config_manager = state.config_manager.lock().map_err(|e| e.to_string())?;
    Ok(config_manager.save_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn set_midi_dir(state: State<AppState>, path: String) -> Result<(), String> {
    let mut config_manager = state.config_manager.lock().map_err(|e| e.to_string())?;
    config_manager.set_midi_dir(std::path::PathBuf::from(path));
    let app_config = state.app_config.lock().map_err(|e| e.to_string())?;
    config_manager.save(&app_config);
    Ok(())
}

#[tauri::command]
pub fn get_midi_dir(state: State<AppState>) -> Result<String, String> {
    let config_manager = state.config_manager.lock().map_err(|e| e.to_string())?;
    Ok(config_manager.midi_dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn load_app_config(state: State<AppState>) -> Result<Value, String> {
    let app_config = state.app_config.lock().map_err(|e| e.to_string())?;
    Ok(app_config.clone())
}

pub fn merge_app_config(current: &Value, patch: &Value) -> Value {
    match (current, patch) {
        (Value::Object(current_map), Value::Object(patch_map)) => {
            let mut merged = current_map.clone();
            for (k, v) in patch_map {
                merged.insert(k.clone(), v.clone());
            }
            Value::Object(merged)
        }
        _ => patch.clone(),
    }
}

pub fn patch_app_config(state: &AppState, patch: &Value) -> Result<(), String> {
    let mut app_config = state.app_config.lock().map_err(|e| e.to_string())?;
    *app_config = merge_app_config(&app_config, patch);
    let config_manager = state.config_manager.lock().map_err(|e| e.to_string())?;
    config_manager.save(&app_config);
    Ok(())
}

#[tauri::command]
pub fn save_app_config(state: State<AppState>, patch: Value) -> Result<(), String> {
    patch_app_config(&state, &patch)
}

#[tauri::command]
pub async fn check_for_updates_now<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<crate::managers::update_manager::UpdateCheckOutcome, String> {
    let current_version = app.package_info().version.to_string();
    Ok(crate::managers::update_manager::check_for_updates(&current_version).await)
}
