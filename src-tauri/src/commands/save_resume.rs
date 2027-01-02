use std::collections::HashMap;
use std::collections::HashSet;
use std::collections::VecDeque;
use std::path::Path;
use serde_json::Value;
use crate::core::atomic_write::write_json_atomic;
use crate::core::config::PlaybackConfig;
use crate::core::input_scan::scan_events;
use crate::core::midi::TempoMap;
use crate::core::models::KeyEvent;
use crate::core::models::Note;
use crate::core::pedal::curve::ThresholdNode;
use crate::core::pedal::legacy::saved_pedal_curves;
use crate::state::AppState;
use crate::state::PlaybackSession;
use tauri::Manager;
use super::*;

pub fn validate_save_data(data: &Value) -> Result<(), String> {
    let metadata = data
        .get("metadata")
        .and_then(|v| v.as_object())
        .ok_or("Save file is missing 'metadata'.")?;
    let events = data
        .get("compiled_events")
        .and_then(|v| v.as_array())
        .filter(|a| !a.is_empty())
        .ok_or("Save file has no compiled events.")?;

    let first = &events[0];
    if first.get("time").and_then(|v| v.as_f64()).is_none() {
        return Err("Save file's first event is missing a valid 'time'.".to_string());
    }
    if first.get("priority").and_then(json_number_as_i32).is_none() {
        return Err("Save file's first event is missing a valid 'priority'.".to_string());
    }
    if first.get("action").and_then(|v| v.as_str()).is_none() {
        return Err("Save file's first event is missing a valid 'action'.".to_string());
    }
    if first.get("key_char").and_then(|v| v.as_str()).is_none() {
        return Err("Save file's first event is missing a valid 'key_char'.".to_string());
    }
    if !metadata.contains_key("track_details") || !metadata.contains_key("compiled_pedal_count") {
        return Err(
            "Save file is from an older, incompatible version and cannot be loaded.".to_string(),
        );
    }
    Ok(())
}

pub fn load_save_file_logic(path: &Path) -> Result<Value, String> {
    let content = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    let mut data: Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    validate_save_data(&data)?;

    let now_iso = chrono::Local::now().to_rfc3339();
    if let Some(metadata) = data.get_mut("metadata").and_then(|v| v.as_object_mut()) {
        metadata.insert("last_accessed".to_string(), serde_json::json!(now_iso));
    }

    let owned_path = path.to_path_buf();
    let stamped = data.clone();
    std::thread::spawn(move || {
        let _ = write_json_atomic(&owned_path, &stamped);
    });

    Ok(data)
}

#[tauri::command]
pub fn load_save_file(filepath: String) -> Result<Value, String> {
    load_save_file_logic(Path::new(&filepath))
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct EditTrack {
    pub index: i32,
    pub role: String,
    pub name: String,
    pub note_count: usize,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct SaveEditPlan {
    pub midi_file: String,
    pub settings: PlaybackConfig,
    pub tracks: Vec<EditTrack>,
    pub legacy_pedal_thresholds: bool,
}

pub(crate) const EDIT_NO_SETTINGS: &str =
    "This save has no recorded settings, so it cannot be reopened for editing. Use Load to play it as saved.";

pub(crate) const EDIT_NO_MIDI_PATH: &str = "This save does not record which MIDI file it came from, so it cannot be reopened for \
     editing. Use Load to play it as saved.";

pub(crate) const EDIT_NO_TRACKS: &str =
    "This save does not record its track selection, so it cannot be reopened for editing. Use Load to play it as saved.";

pub(crate) const CURVE_KEYS: [&str; 2] = ["pedal_curve_on", "pedal_curve_off"];

pub(crate) fn edit_track_not_found(name: &str) -> String {
    format!(
        "The track \"{name}\" that this save used was not found in the MIDI file. The file may have changed since \
         the save was made."
    )
}

pub(crate) fn resolve_edit_tracks(details: &[Value], parsed: &[TrackSummary]) -> Result<Vec<EditTrack>, String> {
    let explicit: Vec<Option<i32>> = details
        .iter()
        .map(|detail| detail.get("index").and_then(json_number_as_i32))
        .collect();
    let mut claimed: HashSet<i32> = explicit.iter().flatten().copied().collect();
    let mut resolved = Vec::with_capacity(details.len());
    for (detail, explicit_index) in details.iter().zip(explicit) {
        let name = detail.get("name").and_then(|v| v.as_str()).unwrap_or_default();
        let note_count = detail.get("note_count").and_then(|v| v.as_u64());
        let role = detail
            .get("role")
            .and_then(|v| v.as_str())
            .ok_or_else(|| format!("The track \"{name}\" in this save has no hand role, so it cannot be reopened for editing."))?;
        let track = match explicit_index {
            Some(index) => parsed.iter().find(|t| t.index == index),
            None => {
                let found = parsed.iter().find(|t| {
                    !claimed.contains(&t.index) && t.name == name && Some(t.note_count as u64) == note_count
                });
                if let Some(t) = found {
                    claimed.insert(t.index);
                }
                found
            }
        }
        .ok_or_else(|| edit_track_not_found(name))?;
        resolved.push(EditTrack {
            index: track.index,
            role: role.to_string(),
            name: track.name.clone(),
            note_count: track.note_count,
        });
    }
    Ok(resolved)
}

pub fn save_edit_plan_logic(save_data: &Value) -> Result<SaveEditPlan, String> {
    let metadata = save_data
        .get("metadata")
        .and_then(|v| v.as_object())
        .ok_or("Save file is missing 'metadata'.")?;
    let settings_value = metadata
        .get("playback_settings")
        .filter(|v| v.is_object())
        .ok_or(EDIT_NO_SETTINGS)?;

    let mut without_curves = settings_value.clone();
    if let Some(object) = without_curves.as_object_mut() {
        for key in CURVE_KEYS {
            object.remove(key);
        }
    }
    let mut settings: PlaybackConfig = serde_json::from_value(without_curves)
        .map_err(|e| format!("This save's settings could not be read: {e}"))?;

    if settings.midi_file.trim().is_empty() {
        return Err(EDIT_NO_MIDI_PATH.to_string());
    }
    let midi_file = settings.midi_file.clone();
    if !Path::new(&midi_file).is_file() {
        return Err(format!(
            "The MIDI file for this save was not found: {midi_file}. Move it back to that location, or use Load to \
             play the save as it was."
        ));
    }
    let (_, _, _, _, parsed) = parse_midi_structure_logic(&midi_file)
        .map_err(|e| format!("The MIDI file for this save could not be read: {e}"))?;

    let details = metadata
        .get("track_details")
        .and_then(|v| v.as_array())
        .filter(|a| !a.is_empty())
        .ok_or(EDIT_NO_TRACKS)?;
    let tracks = resolve_edit_tracks(details, &parsed.tracks)?;

    let curves = saved_pedal_curves(Some(settings_value));
    settings.pedal_curve_on = curves.on;
    settings.pedal_curve_off = curves.off;

    Ok(SaveEditPlan {
        midi_file,
        settings,
        tracks,
        legacy_pedal_thresholds: curves.legacy,
    })
}

#[tauri::command]
pub async fn load_save_for_edit(filepath: String) -> Result<SaveEditPlan, String> {
    run_blocking(move || {
        let data = load_save_file_logic(Path::new(&filepath))?;
        save_edit_plan_logic(&data)
    })
    .await
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ResumedSession {
    pub final_notes: Vec<Note>,
    pub played_notes: Vec<Note>,
    pub total_dur: f64,
    pub tempo_events: Vec<(f64, u32)>,
    pub time_signatures: Vec<(f64, u8, u8)>,
    pub measure_boundaries: Vec<(f64, f64)>,
    pub track_count: usize,
    pub pedal_count: i64,
    pub pedal_intervals: Vec<(f64, f64)>,
    pub pedal_curve_on: Vec<ThresholdNode>,
    pub pedal_curve_off: Vec<ThresholdNode>,
    pub legacy_pedal_thresholds: bool,
}

pub(crate) fn json_number_as_i32(v: &Value) -> Option<i32> {
    if let Some(i) = v.as_i64() {
        return i32::try_from(i).ok();
    }
    let f = v.as_f64()?;
    if f.is_finite() && f.fract() == 0.0 {
        i32::try_from(f as i64).ok()
    } else {
        None
    }
}

pub(crate) fn deser_save_event(v: &Value) -> Result<KeyEvent, String> {
    let time = v
        .get("time")
        .and_then(|x| x.as_f64())
        .filter(|t| t.is_finite())
        .ok_or("event is missing a valid 'time'")?;
    let priority = v
        .get("priority")
        .and_then(json_number_as_i32)
        .ok_or("event is missing a valid 'priority'")?;
    let action = v
        .get("action")
        .and_then(|x| x.as_str())
        .ok_or("event is missing a valid 'action'")?
        .to_string();
    let key_char = v
        .get("key_char")
        .and_then(|x| x.as_str())
        .ok_or("event is missing a valid 'key_char'")?
        .to_string();
    let pitch = v.get("pitch").and_then(json_number_as_i32);
    let velocity = v.get("velocity").and_then(json_number_as_i32);
    Ok(KeyEvent {
        time,
        priority,
        action,
        key_char,
        pitch,
        velocity,
    })
}

pub fn reconstruct_notes_for_visualizer(events: &[KeyEvent]) -> Vec<Note> {
    let mut open: HashMap<i32, VecDeque<(f64, i32)>> = HashMap::new();
    let mut notes = Vec::new();
    let mut id_counter = 0i32;

    for ev in events {
        let Some(pitch) = ev.pitch else { continue };
        match ev.action.as_str() {
            "press" => {
                open.entry(pitch)
                    .or_default()
                    .push_back((ev.time, ev.velocity.unwrap_or(64)));
            }
            "release" => {
                if let Some(queue) = open.get_mut(&pitch) {
                    if let Some((start, velocity)) = queue.pop_front() {
                        let duration = ev.time - start;
                        if duration > 0.0 {
                            notes.push(Note {
                                id: id_counter,
                                pitch,
                                velocity,
                                start_time: start,
                                duration,
                                hand: "unknown".to_string(),
                                original_track_index: -1,
                                channel: -1,
                            });
                            id_counter += 1;
                        }
                    }
                }
            }
            _ => {}
        }
    }

    notes
}

pub fn resume_from_save_logic(
    save_data: &Value,
    session: &mut PlaybackSession,
) -> Result<ResumedSession, String> {
    validate_save_data(save_data)?;
    let events_json = save_data
        .get("compiled_events")
        .and_then(|v| v.as_array())
        .ok_or("Save file has no compiled events.")?;

    let mut events: Vec<KeyEvent> = Vec::with_capacity(events_json.len());
    for (i, ev) in events_json.iter().enumerate() {
        events.push(deser_save_event(ev).map_err(|e| format!("Save file event #{i}: {e}"))?);
    }
    scan_events(&events)?;
    events.sort();

    let final_notes = reconstruct_notes_for_visualizer(&events);
    let pedal_intervals = extract_pedal_intervals(&events);
    let max_time = events
        .iter()
        .map(|e| e.time)
        .fold(f64::NEG_INFINITY, f64::max);
    let total_dur = if max_time.is_finite() && max_time > 0.0 { max_time } else { 1.0 };

    let resumed_tempo_map = TempoMap::new(vec![(0.0, 500_000)], vec![]);
    let (tempo_events, time_signatures, measure_boundaries) =
        timeline_tempo_fields(&resumed_tempo_map, total_dur);

    let metadata = save_data.get("metadata");
    let track_count = metadata
        .and_then(|m| m.get("track_details"))
        .and_then(|v| v.as_array())
        .map(|a| a.len())
        .unwrap_or(0);
    let pedal_count = metadata
        .and_then(|m| m.get("compiled_pedal_count"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let saved_curves = saved_pedal_curves(metadata.and_then(|m| m.get("playback_settings")));

    session.final_notes = Some(final_notes.clone());
    session.humanized_notes = None;
    session.note_events = None;
    session.pedal_events = None;
    session.merged_events = Some(events);
    session.tempo_map = Some(resumed_tempo_map);
    session.total_dur = total_dur;
    session.midi_pedal_events = Vec::new();
    session.notes_config_snapshot = None;
    session.pedal_config_snapshot = None;

    Ok(ResumedSession {
        played_notes: final_notes.clone(),
        final_notes,
        total_dur,
        tempo_events,
        time_signatures,
        measure_boundaries,
        track_count,
        pedal_count,
        pedal_intervals,
        pedal_curve_on: saved_curves.on,
        pedal_curve_off: saved_curves.off,
        legacy_pedal_thresholds: saved_curves.legacy,
    })
}

#[tauri::command]
pub async fn resume_from_save<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    filepath: String,
) -> Result<ResumedSession, String> {
    run_blocking(move || {
        let data = load_save_file_logic(Path::new(&filepath))?;
        let state = app.state::<AppState>();
        let mut session = state.playback_session.lock().map_err(|e| e.to_string())?;
        resume_from_save_logic(&data, &mut session)
    })
    .await
}

pub(crate) fn clear_loaded_song_logic(state: &AppState) -> Result<(), String> {
    *state.playback_session.lock().map_err(|e| e.to_string())? = PlaybackSession::default();
    *state.parsed_tracks.lock().map_err(|e| e.to_string())? = None;
    *state.parsed_tempo_map.lock().map_err(|e| e.to_string())? = None;
    *state.loaded_pedal_count.lock().map_err(|e| e.to_string())? = 0;
    state.midi_pedal_events.lock().map_err(|e| e.to_string())?.clear();
    Ok(())
}

#[tauri::command]
pub async fn clear_loaded_song<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        clear_loaded_song_logic(&state)
    })
    .await
}
