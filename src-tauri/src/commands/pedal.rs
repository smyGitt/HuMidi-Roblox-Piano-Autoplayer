use std::sync::Arc;
use crate::core::compiler::compile_pedal_events;
use crate::core::compiler::merge_compiled;
use crate::core::config::PlaybackConfig;
use crate::core::models::KeyEvent;
use crate::core::pedal::model::PedalModel;
use crate::core::pedal::model::FEATURES;
use crate::core::pedal::curve::ThresholdNode;
use crate::core::pedal::FPS as PEDAL_CONFIDENCE_FPS;
use crate::core::section_analyzer::SectionAnalyzer;
use crate::core::session_cache;
use crate::state::AppState;
use crate::state::PlaybackSession;
use tauri::path::BaseDirectory;
use tauri::Manager;
use tauri::State;
use super::*;

pub(crate) fn pedal_resource_path<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
) -> Result<std::path::PathBuf, String> {
    app.path()
        .resolve("resources/pedal_bilstm.safetensors", BaseDirectory::Resource)
        .map_err(|e| e.to_string())
}

pub(crate) fn load_pedal_model(
    state: &AppState,
    resolve_path: impl FnOnce() -> Result<std::path::PathBuf, String>,
) -> Result<Arc<PedalModel>, String> {
    let cached = state.pedal_model.lock().map_err(|e| e.to_string())?.clone();
    if let Some(model) = cached {
        return Ok(model);
    }
    let loaded = Arc::new(PedalModel::load(resolve_path()?).map_err(|e| e.to_string())?);
    let mut guard = state.pedal_model.lock().map_err(|e| e.to_string())?;
    Ok(Arc::clone(guard.get_or_insert(loaded)))
}

pub(crate) fn pedal_model_for(
    state: &AppState,
    config: &PlaybackConfig,
    resolve_path: impl FnOnce() -> Result<std::path::PathBuf, String>,
) -> Result<Option<Arc<PedalModel>>, String> {
    if matches!(config.pedal_style.as_str(), "ai" | "hybrid") {
        load_pedal_model(state, resolve_path).map(Some)
    } else {
        Ok(None)
    }
}

#[tauri::command]
pub fn run_pedal_smoketest<R: tauri::Runtime>(
    state: State<AppState>,
    app: tauri::AppHandle<R>,
) -> Result<Vec<f32>, String> {
    let model = load_pedal_model(&state, || pedal_resource_path(&app))?;

    let t_len = 50usize;
    let seq = vec![0.0f32; t_len * FEATURES];
    let preds = model.forward(&seq, t_len).map_err(|e| e.to_string())?;
    Ok(preds.into_iter().take(10).collect())
}

pub fn extract_pedal_intervals(events: &[KeyEvent]) -> Vec<(f64, f64)> {
    let mut intervals = Vec::new();
    let mut down_time: Option<f64> = None;
    let mut pedal_events: Vec<&KeyEvent> = events.iter().filter(|ev| ev.action == "pedal").collect();
    pedal_events.sort_by(|a, b| a.cmp(b));
    for ev in pedal_events {
        match ev.key_char.as_str() {
            "down" => {
                if down_time.is_none() {
                    down_time = Some(ev.time);
                }
            }
            "up" => {
                if let Some(start) = down_time {
                    intervals.push((start, ev.time));
                    down_time = None;
                }
            }
            _ => {}
        }
    }
    intervals
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct PedalData {
    pub pedal_intervals: Vec<(f64, f64)>,
    pub curve_on: Vec<ThresholdNode>,
    pub curve_off: Vec<ThresholdNode>,
    pub confidence: Vec<f32>,
    pub confidence_fps: f64,
}

pub fn compile_pedal_logic(
    config: &PlaybackConfig,
    model: Option<&PedalModel>,
    session: &mut PlaybackSession,
) -> Result<PedalData, String> {
    if session.notes_config_snapshot.is_none() {
        return Err("Notes must be compiled before pedal.".to_string());
    }
    let final_notes = session
        .final_notes
        .clone()
        .ok_or("Missing compiled notes.")?;
    let humanized_notes = session
        .humanized_notes
        .clone()
        .ok_or("Missing compiled notes.")?;
    let note_events = session.note_events.clone().ok_or("Missing compiled notes.")?;
    let tempo_map = session.tempo_map.clone().ok_or("Missing compiled notes.")?;
    let midi_pedal_events = session.midi_pedal_events.clone();
    let total_dur = session.total_dur;

    let pedal_notes = if config.pedal_before_humanize {
        final_notes.clone()
    } else {
        let mut notes = humanized_notes.clone();
        notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());
        notes
    };
    let sections = SectionAnalyzer::new(pedal_notes.clone(), &tempo_map).analyze();
    let midi_pedal_opt = if midi_pedal_events.is_empty() {
        None
    } else {
        Some(midi_pedal_events.as_slice())
    };
    let (pedal_events, ai_meta) = compile_pedal_events(
        model,
        config,
        &pedal_notes,
        &sections,
        midi_pedal_opt,
    );
    let merged_events = merge_compiled(&note_events, &pedal_events);
    let pedal_intervals = extract_pedal_intervals(&pedal_events);

    session.pedal_events = Some(pedal_events.clone());
    session.merged_events = Some(merged_events);
    session.pedal_config_snapshot = Some(session_cache::extract_pedal_config(config));

    session_cache::write_cache(
        session_cache::extract_notes_config(config),
        session_cache::extract_pedal_config(config),
        &note_events,
        &pedal_events,
        &humanized_notes,
        &final_notes,
        session_cache::tempo_map_to_dict(&tempo_map),
        total_dur,
    );

    let (curve_on, curve_off, confidence) = match ai_meta {
        Some(t) => (t.curves.on, t.curves.off, t.confidence),
        None => (Vec::new(), Vec::new(), Vec::new()),
    };

    Ok(PedalData {
        pedal_intervals,
        curve_on,
        curve_off,
        confidence,
        confidence_fps: PEDAL_CONFIDENCE_FPS,
    })
}

pub(crate) fn compile_pedal_blocking<R: tauri::Runtime>(
    state: &AppState,
    app: &tauri::AppHandle<R>,
    config: &PlaybackConfig,
) -> Result<PedalData, String> {
    let model = pedal_model_for(state, config, || pedal_resource_path(app))?;
    let mut session = state.playback_session.lock().map_err(|e| e.to_string())?;
    compile_pedal_logic(config, model.as_deref(), &mut session)
}

#[tauri::command]
pub async fn compile_pedal<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
) -> Result<PedalData, String> {
    run_blocking(move || compile_pedal_blocking(&app.state::<AppState>(), &app, &config)).await
}

#[tauri::command]
pub async fn compile_pedal_and_play<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
) -> Result<PedalData, String> {
    run_blocking(move || {
        let state = app.state::<AppState>();
        let data = compile_pedal_blocking(&state, &app, &config)?;
        start_playback_blocking(&state, &app, config, 0.0)?;
        Ok(data)
    })
    .await
}
