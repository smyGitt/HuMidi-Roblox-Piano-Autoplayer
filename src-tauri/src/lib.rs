pub use crate::core::host::prepare_webview;
pub mod commands;
pub mod core;
pub mod managers;
pub mod state;

use state::AppState;
use tauri::{Emitter, Manager};

pub fn invoke_handler<R: tauri::Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
    tauri::generate_handler![
        commands::run_pedal_smoketest,
        commands::parse_midi_structure,
        commands::compile_notes,
        commands::compile_notes_from_sheet,
        commands::compile_pedal,
        commands::compile_pedal_and_play,
        commands::start_playback,
        commands::toggle_pause,
        commands::stop_playback,
        commands::sheet_musicxml,
        commands::set_velocity,
        commands::seek_playback,
        commands::clear_loaded_song,
        commands::get_hotkeys,
        commands::get_action_hotkeys,
        commands::show_osd,
        commands::focus_sober,
        commands::refresh_sober_focus,
        commands::set_speed,
        commands::playlist::prepare_song,
        commands::playlist::set_prepare_limit,
        commands::playlist::load_prepared_song,
        commands::playlist::list_midi_files,
        commands::playlist::midi_durations,
        commands::playlist::add_to_folder,
            commands::playback::set_live_echo,
            commands::playback::set_live_midi,
            commands::playback::list_midi_inputs,
            commands::library::library_dir,
            commands::library::import_song,
            commands::library::discard_song,
            commands::library::check_songs,
        commands::start_action_binding,
        commands::set_save_dir,
        commands::get_save_dir,
        commands::set_midi_dir,
        commands::get_midi_dir,
        commands::load_app_config,
        commands::save_app_config,
        commands::get_themes_file,
        commands::set_themes_dir,
        commands::get_active_theme_name,
        commands::set_active_theme_name,
        commands::get_custom_themes,
        commands::save_custom_theme,
        commands::delete_custom_theme,
        commands::export_theme_file,
        commands::import_theme_file,
        commands::write_text_file,
        commands::read_image_data_url,
            commands::read_cover_image,
        commands::save_playback,
        commands::check_save_name,
        commands::load_save_file,
        commands::list_saves,
        commands::resume_from_save,
        commands::load_save_for_edit,
        commands::rename_save,
        commands::delete_save,
        commands::translate_sheet_to_notes,
        commands::notes_to_sheet,
        commands::start_binding,
        commands::start_save_binding,
        commands::forward_key,
        commands::check_for_updates_now,
        commands::write_log,
        commands::get_log_dir,
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    core::webkit_env::apply_process_defaults();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(AppState::default())
        .on_page_load(|webview, payload| core::window_nudge::nudge_after_load(webview, payload.event()))
        .setup(|app| {
            if let Ok(dir) = app.path().app_log_dir() {
                core::logfile::init(&dir);
            }
            core::logfile::record_panics();
            core::logfile::write(
                core::logfile::Level::Info,
                &format!(
                    "HuMidi {} started (session: {}, desktop: {})",
                    app.package_info().version,
                    std::env::var("XDG_SESSION_TYPE").unwrap_or_else(|_| "unknown".into()),
                    std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_else(|_| "unknown".into()),
                ),
            );

            commands::spawn_hotkey_listener(app.handle().clone());

            let auto_check = {
                let state = app.state::<AppState>();
                let config = state.app_config.lock().unwrap();
                managers::update_manager::auto_check_enabled(&config)
            };
            if auto_check {
                let app_handle = app.handle().clone();
                let current_version = app.package_info().version.to_string();
                tauri::async_runtime::spawn(async move {
                    if let managers::update_manager::UpdateCheckOutcome::UpdateAvailable { tag, url } =
                        managers::update_manager::check_for_updates(&current_version).await
                    {
                        let _ = app_handle.emit(
                            "update-available",
                            serde_json::json!({
                                "tag": tag,
                                "url": url,
                                "currentVersion": current_version,
                            }),
                        );
                    }
                });
            }

            Ok(())
        })
        .invoke_handler(invoke_handler())
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            #[cfg(windows)]
            if let tauri::RunEvent::WindowEvent { label, event: tauri::WindowEvent::Destroyed, .. } = &event {
                if label == "main" {
                    app_handle.exit(0);
                }
            }
            if let tauri::RunEvent::ExitRequested { .. } = event {
                commands::shutdown_playback_now(app_handle.state::<AppState>().inner());
                core::session_cache::clear_cache();
            }
        });
}
