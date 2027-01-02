use std::collections::HashMap;
use std::collections::HashSet;
use std::io;
use crate::core::config::PlaybackConfig;
use crate::core::midi::MidiParser;
use crate::core::midi::TempoMap;
use crate::core::models::MidiTrack;
use crate::core::models::Note;
use crate::core::section_analyzer::assign_hands;
use crate::state::AppState;
use tauri::Manager;
use super::*;

#[derive(Debug, Clone, serde::Serialize)]
pub struct TrackSummary {
    pub index: i32,
    pub name: String,
    pub note_count: usize,
    pub instrument_name: String,
    pub is_drum: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ParsedMidiStructure {
    pub tracks: Vec<TrackSummary>,
    pub initial_bpm: f64,
    /// Sustain pedal presses written in the file.
    pub midi_pedals: u32,
}

pub fn parse_midi_structure_logic(
    filepath: &str,
) -> io::Result<(Vec<MidiTrack>, TempoMap, u32, Vec<(f64, bool)>, ParsedMidiStructure)> {
    let (tracks, tempo_map, pedal_count, midi_pedal_events) =
        MidiParser::parse_structure(filepath, 1.0)?;

    let summaries: Vec<TrackSummary> = tracks
        .iter()
        .map(|t| TrackSummary {
            index: t.index,
            name: t.name.clone(),
            note_count: t.note_count(),
            instrument_name: t.instrument_name(),
            is_drum: t.is_drum,
        })
        .collect();
    let initial_bpm = tempo_map.initial_bpm();

    Ok((
        tracks,
        tempo_map,
        pedal_count,
        midi_pedal_events,
        ParsedMidiStructure {
            tracks: summaries,
            initial_bpm,
            midi_pedals: pedal_count,
        },
    ))
}

#[tauri::command]
pub async fn parse_midi_structure<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    filepath: String,
) -> Result<ParsedMidiStructure, String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        let (tracks, tempo_map, pedal_count, midi_pedal_events, result) =
            parse_midi_structure_logic(&filepath).map_err(|e| e.to_string())?;

        *state.parsed_tracks.lock().map_err(|e| e.to_string())? = Some(tracks);
        *state.parsed_tempo_map.lock().map_err(|e| e.to_string())? = Some(tempo_map);
        *state.loaded_pedal_count.lock().map_err(|e| e.to_string())? = pedal_count;
        *state.midi_pedal_events.lock().map_err(|e| e.to_string())? = midi_pedal_events;

        Ok(result)
    })
    .await
}

pub fn apply_hand_assignment(notes: &mut [Note], config: &PlaybackConfig) {
    if config.simulate_hands {
        assign_hands(notes);
    } else {
        for note in notes.iter_mut() {
            if note.hand == "unknown" {
                note.hand = if note.pitch < 60 { "left" } else { "right" }.to_string();
            }
        }
    }
}

/// Reads the hands off the file's own tracks (a piano score exports one per
/// staff): a track pitched above the midpoint of the highest and lowest track
/// is the right hand, one below it the left. Empty when there are not two
/// tracks to compare, and a hand picked by the user is never changed.
pub(crate) fn hands_by_track(tracks: &[MidiTrack], roles: &HashMap<i32, &str>) -> HashMap<i32, &'static str> {
    let means: Vec<(i32, f64)> = tracks
        .iter()
        .filter(|t| roles.contains_key(&t.index) && !t.is_drum && !t.notes.is_empty())
        .map(|t| {
            let sum: f64 = t.notes.iter().map(|n| f64::from(n.pitch)).sum();
            (t.index, sum / t.notes.len() as f64)
        })
        .collect();
    let highest = means.iter().map(|m| m.1).fold(f64::MIN, f64::max);
    let lowest = means.iter().map(|m| m.1).fold(f64::MAX, f64::min);
    if means.len() < 2 || highest <= lowest {
        return HashMap::new();
    }
    let middle = (highest + lowest) / 2.0;
    means
        .into_iter()
        .map(|(index, mean)| (index, if mean >= middle { "right" } else { "left" }))
        .collect()
}

pub(crate) fn assign_track_roles(
    tracks: &[MidiTrack],
    selected_tracks_info: &[(i32, String)],
    hands_from_tracks: bool,
) -> Vec<Note> {
    let selected_indices: HashSet<i32> = selected_tracks_info.iter().map(|(idx, _)| *idx).collect();
    let role_map: HashMap<i32, &str> = selected_tracks_info
        .iter()
        .map(|(idx, role)| (*idx, role.as_str()))
        .collect();

    let by_track = if hands_from_tracks {
        hands_by_track(tracks, &role_map)
    } else {
        HashMap::new()
    };

    let mut final_notes: Vec<Note> = Vec::new();
    for track in tracks {
        if !selected_indices.contains(&track.index) {
            continue;
        }
        let role = role_map.get(&track.index).copied();
        for note in &track.notes {
            let mut new_note = note.clone();
            match role {
                Some("Left Hand") => new_note.hand = "left".to_string(),
                Some("Right Hand") => new_note.hand = "right".to_string(),
                _ => {
                    if let Some(&hand) = by_track.get(&track.index) {
                        new_note.hand = hand.to_string();
                    }
                }
            }
            final_notes.push(new_note);
        }
    }
    final_notes
}

pub(crate) fn validate_tempo_scale(tempo: f64) -> io::Result<()> {
    if !tempo.is_finite() || tempo <= 0.0 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("Tempo multiplier must be a positive, finite number (got {tempo})"),
        ));
    }
    Ok(())
}

pub fn prepare_notes_from_bytes(
    data: &[u8],
    config: &PlaybackConfig,
    selected_tracks_info: &[(i32, String)],
) -> io::Result<(Vec<Note>, crate::core::midi::TempoMap, Vec<(f64, bool)>)> {
    validate_tempo_scale(config.tempo)?;
    let (tracks, tempo_map, _pedal_cc_count, midi_pedal_events) =
        MidiParser::parse_bytes(data, config.tempo)?;

    let mut final_notes = assign_track_roles(&tracks, selected_tracks_info, config.hands_from_tracks);
    final_notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());
    apply_hand_assignment(&mut final_notes, config);

    Ok((final_notes, tempo_map, midi_pedal_events))
}

pub fn prepare_notes(
    config: &PlaybackConfig,
    selected_tracks_info: &[(i32, String)],
) -> io::Result<(Vec<Note>, crate::core::midi::TempoMap, Vec<(f64, bool)>)> {
    validate_tempo_scale(config.tempo)?;
    let (tracks, tempo_map, _pedal_cc_count, midi_pedal_events) =
        MidiParser::parse_structure(&config.midi_file, config.tempo)?;

    let mut final_notes = assign_track_roles(&tracks, selected_tracks_info, config.hands_from_tracks);
    final_notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());
    apply_hand_assignment(&mut final_notes, config);

    Ok((final_notes, tempo_map, midi_pedal_events))
}
