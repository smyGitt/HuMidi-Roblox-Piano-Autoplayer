use std::collections::HashMap;
use std::path::Path;
use serde_json::Value;
use crate::core::atomic_write::write_json_atomic;
use crate::core::config::PlaybackConfig;
use crate::core::models::KeyEvent;
use crate::core::models::MidiTrack;
use crate::state::AppState;
use crate::state::PlaybackSession;
use tauri::Manager;
use tauri::State;
use super::*;

pub(crate) fn ser_save_event(ev: &KeyEvent) -> Value {
    serde_json::json!({
        "time": ev.time,
        "priority": ev.priority,
        "action": ev.action,
        "key_char": ev.key_char,
        "pitch": ev.pitch,
        "velocity": ev.velocity,
    })
}

pub(crate) fn save_output_path(save_dir: &Path, save_name: &str) -> Result<(String, std::path::PathBuf), String> {
    let name = sanitize_save_name(save_name)?;
    let output_path = save_dir.join(format!("{name}.json"));
    if output_path.exists() {
        return Err(format!("A save named \"{name}\" already exists."));
    }
    Ok((name, output_path))
}

#[tauri::command]
pub fn check_save_name(state: State<AppState>, name: String) -> Result<String, String> {
    let save_dir = state
        .config_manager
        .lock()
        .map_err(|e| e.to_string())?
        .save_dir
        .clone();
    save_output_path(&save_dir, &name).map(|(cleaned, _)| cleaned)
}

pub fn save_playback_logic(
    config: &PlaybackConfig,
    session: &PlaybackSession,
    tracks: &[MidiTrack],
    selected_tracks_info: &[(i32, String)],
    save_dir: &Path,
    original_filename: &str,
    save_name: &str,
) -> Result<String, String> {
    save_output_path(save_dir, save_name)?;
    let events = session
        .merged_events
        .as_deref()
        .ok_or("Pedal must be compiled before saving.")?;

    if events.is_empty() {
        return Err(
            "The compiled playback has zero events -- nothing to save. Verify that the selected \
             tracks contain notes within the keyboard's playable range."
                .to_string(),
        );
    }

    let serialized_events: Vec<Value> = events.iter().map(ser_save_event).collect();

    let track_map: HashMap<i32, &MidiTrack> = tracks.iter().map(|t| (t.index, t)).collect();
    let track_details: Vec<Value> = selected_tracks_info
        .iter()
        .map(|(idx, role)| {
            let track = track_map.get(idx).copied();
            let pitches: Vec<i32> = track
                .map(|t| t.notes.iter().map(|n| n.pitch).collect())
                .unwrap_or_default();
            serde_json::json!({
                "index": idx,
                "name": track.map(|t| t.name.clone()).unwrap_or_default(),
                "note_count": track.map(|t| t.notes.len()).unwrap_or(0),
                "pitch_min": pitches.iter().min(),
                "pitch_max": pitches.iter().max(),
                "role": role,
            })
        })
        .collect();

    let mut action_counts: HashMap<&str, i64> =
        [("press", 0i64), ("release", 0), ("pedal", 0)].into_iter().collect();
    let mut compiled_pedal_count = 0i64;
    for ev in events {
        if let Some(c) = action_counts.get_mut(ev.action.as_str()) {
            *c += 1;
        }
        if ev.action == "pedal" && ev.key_char == "down" {
            compiled_pedal_count += 1;
        }
    }

    let now_iso = chrono::Local::now().to_rfc3339();
    let config_value = serde_json::to_value(config).map_err(|e| e.to_string())?;
    let metadata = serde_json::json!({
        "creation_timestamp": now_iso,
        "last_accessed": now_iso,
        "source_midi_filename": original_filename,
        "playback_settings": config_value,
        "track_details": track_details,
        "compiled_pedal_count": compiled_pedal_count,
    });
    let save_data = serde_json::json!({
        "metadata": metadata,
        "compiled_events": serialized_events,
    });

    let (_, output_path) = save_output_path(save_dir, save_name)?;

    write_json_atomic(&output_path, &save_data).map_err(|e| e.to_string())?;

    Ok(output_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn save_playback<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
    selected_tracks_info: Vec<(i32, String)>,
    original_filename: String,
    save_name: String,
) -> Result<String, String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        let tracks = state
            .parsed_tracks
            .lock()
            .map_err(|e| e.to_string())?
            .clone()
            .ok_or("No MIDI file has been parsed.")?;
        let save_dir = state
            .config_manager
            .lock()
            .map_err(|e| e.to_string())?
            .save_dir
            .clone();

        let session = state.playback_session.lock().map_err(|e| e.to_string())?;
        save_playback_logic(
            &config,
            &session,
            &tracks,
            &selected_tracks_info,
            &save_dir,
            &original_filename,
            &save_name,
        )
    })
    .await
}
