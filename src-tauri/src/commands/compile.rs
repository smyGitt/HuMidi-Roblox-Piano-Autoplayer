use std::io;
use crate::core::compiler::{compile_note_events_with_played, echo_notes, events_with_echoes};
use crate::core::config::PlaybackConfig;
use crate::core::input_scan::scan_events;
use crate::core::midi::KeyMapper;
use crate::core::midi::TempoMap;
use crate::core::models::Note;
use crate::core::section_analyzer::SectionAnalyzer;
use crate::core::session_cache;
use crate::core::tempo_vary::TempoWarp;
use crate::core::translator::VirtualPianoFormat;
use crate::state::AppState;
use crate::state::PlaybackSession;
use tauri::Manager;
use super::*;

#[derive(Debug, Clone, serde::Serialize)]
pub struct TimelineData {
    pub final_notes: Vec<Note>,
    pub played_notes: Vec<Note>,
    /// Live-delay repeats, kept apart so the visualizer can hide them.
    pub echo_notes: Vec<Note>,
    pub total_dur: f64,
    pub tempo_events: Vec<(f64, u32)>,
    pub time_signatures: Vec<(f64, u8, u8)>,
    pub measure_boundaries: Vec<(f64, f64)>,
}

pub(crate) type TempoFields = (Vec<(f64, u32)>, Vec<(f64, u8, u8)>, Vec<(f64, f64)>);

pub(crate) fn timeline_tempo_fields(tempo_map: &TempoMap, total_dur: f64) -> TempoFields {
    (
        tempo_map.events().to_vec(),
        tempo_map.time_signatures().to_vec(),
        tempo_map.get_measure_boundaries(total_dur),
    )
}

pub(crate) fn compute_total_dur(final_notes: &[Note]) -> f64 {
    if final_notes.is_empty() {
        1.0
    } else {
        final_notes
            .iter()
            .map(|n| n.end_time())
            .fold(f64::NEG_INFINITY, f64::max)
    }
}

/// Stretches the score for "Vary Tempo"; the caller moves anything else along with it.
fn wander_tempo(config: &PlaybackConfig, notes: &mut [Note]) -> Option<TempoWarp> {
    let warp = TempoWarp::new(config, compute_total_dur(notes), &mut rand::rng())?;
    for note in notes {
        let end = warp.map(note.end_time());
        note.start_time = warp.map(note.start_time);
        note.duration = end - note.start_time;
    }
    Some(warp)
}

pub fn compile_notes_logic(
    config: &PlaybackConfig,
    selected_tracks_info: &[(i32, String)],
    session: &mut PlaybackSession,
) -> io::Result<TimelineData> {
    let (mut final_notes, tempo_map, mut midi_pedal_events) = prepare_notes(config, selected_tracks_info)?;
    let warp = wander_tempo(config, &mut final_notes);
    if let Some(warp) = &warp {
        for event in &mut midi_pedal_events {
            event.0 = warp.map(event.0);
        }
    }
    let sections = SectionAnalyzer::new(final_notes.clone(), &tempo_map).analyze();
    let (note_events, humanized_notes, played_notes) =
        compile_note_events_with_played(config, &final_notes, &sections);
    let echoes = echo_notes(config, &tempo_map, &played_notes);
    let note_events = if echoes.is_empty() {
        note_events
    } else {
        events_with_echoes(config, &played_notes, &echoes)
    };
    scan_events(&note_events).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let total_dur = compute_total_dur(&final_notes).max(compute_total_dur(&echoes));
    let (tempo_events, time_signatures, mut measure_boundaries) =
        timeline_tempo_fields(&tempo_map, total_dur);
    if let Some(warp) = &warp {
        for (start, end) in &mut measure_boundaries {
            (*start, *end) = (warp.map(*start), warp.map(*end));
        }
    }

    session.notes_config_snapshot = Some(session_cache::extract_notes_config(config));
    session.final_notes = Some(final_notes.clone());
    session.humanized_notes = Some(humanized_notes);
    session.note_events = Some(note_events);
    session.tempo_map = Some(tempo_map);
    session.total_dur = total_dur;
    session.midi_pedal_events = midi_pedal_events;
    session.pedal_events = None;
    session.merged_events = None;
    session.pedal_config_snapshot = None;

    Ok(TimelineData {
        final_notes,
        played_notes,
        echo_notes: echoes,
        total_dur,
        tempo_events,
        time_signatures,
        measure_boundaries,
    })
}

#[tauri::command]
pub async fn compile_notes<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
    selected_tracks_info: Vec<(i32, String)>,
) -> Result<TimelineData, String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        let mut session = state.playback_session.lock().map_err(|e| e.to_string())?;
        compile_notes_logic(&config, &selected_tracks_info, &mut session).map_err(|e| e.to_string())
    })
    .await
}

pub fn compile_notes_from_notes_logic(
    config: &PlaybackConfig,
    mut final_notes: Vec<Note>,
    tempo_map: TempoMap,
    session: &mut PlaybackSession,
) -> TimelineData {
    final_notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());
    apply_hand_assignment(&mut final_notes, config);
    let warp = wander_tempo(config, &mut final_notes);

    let sections = SectionAnalyzer::new(final_notes.clone(), &tempo_map).analyze();
    let (note_events, humanized_notes, played_notes) =
        compile_note_events_with_played(config, &final_notes, &sections);
    let echoes = echo_notes(config, &tempo_map, &played_notes);
    let note_events = if echoes.is_empty() {
        note_events
    } else {
        events_with_echoes(config, &played_notes, &echoes)
    };
    let total_dur = compute_total_dur(&final_notes).max(compute_total_dur(&echoes));
    let (tempo_events, time_signatures, mut measure_boundaries) =
        timeline_tempo_fields(&tempo_map, total_dur);
    if let Some(warp) = &warp {
        for (start, end) in &mut measure_boundaries {
            (*start, *end) = (warp.map(*start), warp.map(*end));
        }
    }

    session.notes_config_snapshot = Some(session_cache::extract_notes_config(config));
    session.final_notes = Some(final_notes.clone());
    session.humanized_notes = Some(humanized_notes);
    session.note_events = Some(note_events);
    session.tempo_map = Some(tempo_map);
    session.total_dur = total_dur;
    session.midi_pedal_events = Vec::new();
    session.pedal_events = None;
    session.merged_events = None;
    session.pedal_config_snapshot = None;

    TimelineData {
        final_notes,
        played_notes,
        echo_notes: echoes,
        total_dur,
        tempo_events,
        time_signatures,
        measure_boundaries,
    }
}

pub fn compile_notes_from_sheet_logic(
    config: &PlaybackConfig,
    sheet_text: &str,
    bpm: f64,
    session: &mut PlaybackSession,
) -> Result<TimelineData, String> {
    if !bpm.is_finite() || bpm <= 0.0 {
        return Err("BPM must be a positive, finite number.".to_string());
    }

    let key_mapper = KeyMapper::new(config.use_88_key_layout);
    let notes = VirtualPianoFormat::parse(sheet_text, bpm, &key_mapper);
    if notes.is_empty() {
        return Err(
            "Sheet produced zero playable notes -- verify the sheet contains mappable \
             characters within the selected keyboard layout."
                .to_string(),
        );
    }

    let tempo_us = (60_000_000.0 / bpm).round().clamp(1.0, u32::MAX as f64) as u32;
    let tempo_map = TempoMap::new(vec![(0.0, tempo_us)], vec![]);

    Ok(compile_notes_from_notes_logic(config, notes, tempo_map, session))
}

#[tauri::command]
pub async fn compile_notes_from_sheet<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
    sheet_text: String,
    bpm: f64,
) -> Result<TimelineData, String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        let mut session = state.playback_session.lock().map_err(|e| e.to_string())?;
        compile_notes_from_sheet_logic(&config, &sheet_text, bpm, &mut session)
    })
    .await
}
