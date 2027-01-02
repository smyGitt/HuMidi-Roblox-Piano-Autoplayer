//! Playlist support: songs are compiled ahead of time and kept in memory, so
//! switching songs only swaps the finished result into the playback session.
//! A humanized result is used once, so no two loads play the same way.

use crate::core::config::PlaybackConfig;
use crate::core::midi::TempoMap;
use crate::core::models::MidiTrack;
use crate::core::pedal::model::PedalModel;
use crate::core::session_cache;
use crate::state::AppState;
use crate::state::PlaybackSession;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::UNIX_EPOCH;

use tauri::Manager;

use super::*;

#[derive(Debug, Clone, serde::Serialize)]
pub struct PreparedSong {
    pub tracks: Vec<TrackSummary>,
    pub initial_bpm: f64,
    pub midi_pedals: u32,
    pub selected_tracks_info: Vec<(i32, String)>,
    pub timeline: TimelineData,
    pub pedal: PedalData,
}

/// Everything loading a song by hand would have left in `AppState`.
pub struct CachedSong {
    pub song: PreparedSong,
    session: PlaybackSession,
    tracks: Vec<MidiTrack>,
    tempo_map: TempoMap,
    pedal_count: u32,
    midi_pedal_events: Vec<(f64, bool)>,
}

/// Oldest use first, never longer than `LIMIT`.
static CACHE: LazyLock<Mutex<Vec<(String, Arc<CachedSong>)>>> = LazyLock::new(Default::default);
pub const DEFAULT_PREPARED: usize = 5;
pub const MAX_PREPARED: usize = 50;
static LIMIT: AtomicUsize = AtomicUsize::new(DEFAULT_PREPARED);

/// The entry for `key`, which becomes the most recently used one.
fn touch<T: Clone>(cache: &mut Vec<(String, T)>, key: &str) -> Option<T> {
    let index = cache.iter().position(|(k, _)| k == key)?;
    let entry = cache.remove(index);
    let found = entry.1.clone();
    cache.push(entry);
    Some(found)
}

/// Adds an entry and drops what no longer fits. An older result for the same
/// file (other settings, or the file changed) would never be used again.
fn store<T>(cache: &mut Vec<(String, T)>, file: &str, key: String, value: T, limit: usize) {
    let same_file = format!("{file}|");
    cache.retain(|(k, _)| !k.starts_with(&same_file));
    cache.push((key, value));
    trim(cache, limit);
}

fn trim<T>(cache: &mut Vec<(String, T)>, limit: usize) {
    let extra = cache.len().saturating_sub(limit.max(1));
    cache.drain(..extra);
}

/// How many songs may be kept prepared in memory.
#[tauri::command]
pub fn set_prepare_limit(limit: usize) -> Result<(), String> {
    let limit = limit.clamp(1, MAX_PREPARED);
    LIMIT.store(limit, Ordering::Relaxed);
    trim(&mut *CACHE.lock().map_err(|e| e.to_string())?, limit);
    Ok(())
}
/// One compile at a time: a skip to a song that is still being prepared waits
/// for that work instead of repeating it on another core.
static COMPILING: Mutex<()> = Mutex::new(());

/// Changes when the file or any setting that affects the compiled result does.
fn cache_key(config: &PlaybackConfig) -> String {
    let stamp = std::fs::metadata(&config.midi_file)
        .and_then(|meta| Ok((meta.len(), meta.modified()?.duration_since(UNIX_EPOCH).unwrap_or_default())))
        .ok();
    format!(
        "{}|{stamp:?}|{}|{}",
        config.midi_file,
        session_cache::extract_notes_config(config),
        session_cache::extract_pedal_config(config),
    )
}

pub fn compile_song(config: &PlaybackConfig, model: Option<&PedalModel>) -> Result<CachedSong, String> {
    let (tracks, tempo_map, pedal_count, midi_pedal_events, parsed) =
        parse_midi_structure_logic(&config.midi_file).map_err(|e| e.to_string())?;
    // The same defaults as the track selection dialog: every track but drums.
    let selected: Vec<(i32, String)> = parsed
        .tracks
        .iter()
        .filter(|t| !t.is_drum)
        .map(|t| (t.index, "Auto-Detect".to_string()))
        .collect();
    if selected.is_empty() {
        return Err("No playable tracks in this file.".to_string());
    }
    let mut session = PlaybackSession::default();
    let timeline = compile_notes_logic(config, &selected, &mut session).map_err(|e| e.to_string())?;
    let pedal = compile_pedal_logic(config, model, &mut session)?;
    Ok(CachedSong {
        song: PreparedSong {
            tracks: parsed.tracks,
            initial_bpm: parsed.initial_bpm,
            midi_pedals: parsed.midi_pedals,
            selected_tracks_info: selected,
            timeline,
            pedal,
        },
        session,
        tracks,
        tempo_map,
        pedal_count,
        midi_pedal_events,
    })
}

/// True when compiling the same song twice gives two different performances.
fn is_randomised(config: &PlaybackConfig) -> bool {
    config.vary_timing
        || config.vary_articulation
        || config.vary_velocity
        || config.enable_chord_roll
        || config.enable_drift_correction
        || config.enable_mistakes
        || config.vary_tempo
}

fn cached_or_compiled<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    config: &PlaybackConfig,
) -> Result<Arc<CachedSong>, String> {
    let key = cache_key(config);
    let lookup = || -> Result<Option<Arc<CachedSong>>, String> {
        Ok(touch(&mut *CACHE.lock().map_err(|e| e.to_string())?, &key))
    };
    if let Some(found) = lookup()? {
        return Ok(found);
    }
    let _busy = COMPILING.lock().map_err(|e| e.to_string())?;
    if let Some(found) = lookup()? {
        return Ok(found);
    }
    let state = app.state::<AppState>();
    let model = pedal_model_for(&state, config, || pedal_resource_path(app))?;
    let compiled = Arc::new(compile_song(config, model.as_deref())?);
    let mut cache = CACHE.lock().map_err(|e| e.to_string())?;
    store(&mut *cache, &config.midi_file, key, Arc::clone(&compiled), LIMIT.load(Ordering::Relaxed));
    Ok(compiled)
}

#[tauri::command]
pub async fn prepare_song<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
) -> Result<(), String> {
    run_blocking(move || cached_or_compiled(&app, &config).map(|_| ())).await
}

/// Makes a song the loaded one, compiling it first if it was not prepared.
#[tauri::command]
pub async fn load_prepared_song<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
) -> Result<PreparedSong, String> {
    run_blocking(move || {
        let cached = cached_or_compiled(&app, &config)?;
        // This performance is now spent; the next load gets a new one.
        if is_randomised(&config) {
            let spent = cache_key(&config);
            CACHE.lock().map_err(|e| e.to_string())?.retain(|(k, _)| *k != spent);
        }
        let state = app.state::<AppState>();
        *state.parsed_tracks.lock().map_err(|e| e.to_string())? = Some(cached.tracks.clone());
        *state.parsed_tempo_map.lock().map_err(|e| e.to_string())? = Some(cached.tempo_map.clone());
        *state.loaded_pedal_count.lock().map_err(|e| e.to_string())? = cached.pedal_count;
        *state.midi_pedal_events.lock().map_err(|e| e.to_string())? = cached.midi_pedal_events.clone();
        *state.playback_session.lock().map_err(|e| e.to_string())? = cached.session.clone();
        Ok(cached.song.clone())
    })
    .await
}

/// Length in seconds at the written tempo, drums left out; `None` if unreadable.
pub fn midi_duration(path: &str) -> Option<f64> {
    let (tracks, ..) = parse_midi_structure_logic(path).ok()?;
    let end = tracks
        .iter()
        .filter(|t| !t.is_drum)
        .flat_map(|t| &t.notes)
        .map(|n| n.start_time + n.duration)
        .fold(0.0, f64::max);
    Some(end)
}

#[tauri::command]
pub async fn midi_durations(files: Vec<String>) -> Result<Vec<Option<f64>>, String> {
    run_blocking(move || Ok(files.iter().map(|f| midi_duration(f)).collect())).await
}

/// Copies MIDI files into a folder playlist's folder. A file whose name is
/// already there is left alone. Returns how many were left alone.
pub fn copy_midi_into(files: &[String], folder: &Path) -> std::io::Result<u32> {
    let mut skipped = 0;
    for file in files.iter().map(Path::new) {
        let Some(name) = file.file_name() else { continue };
        let mut source = std::fs::File::open(file)?;
        match std::fs::OpenOptions::new().write(true).create_new(true).open(folder.join(name)) {
            Ok(mut target) => {
                std::io::copy(&mut source, &mut target)?;
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => skipped += 1,
            Err(e) => return Err(e),
        }
    }
    Ok(skipped)
}

#[tauri::command]
pub async fn add_to_folder(files: Vec<String>, folder: String) -> Result<u32, String> {
    run_blocking(move || copy_midi_into(&files, Path::new(&folder)).map_err(|e| format!("Cannot copy into {folder}: {e}")))
        .await
}

pub fn midi_files_in(dir: &Path) -> std::io::Result<Vec<String>> {
    let mut files: Vec<String> = std::fs::read_dir(dir)?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            let extension = path.extension().and_then(|e| e.to_str()).unwrap_or("");
            path.is_file() && (extension.eq_ignore_ascii_case("mid") || extension.eq_ignore_ascii_case("midi"))
        })
        .filter_map(|path| path.to_str().map(str::to_string))
        .collect();
    files.sort_by_key(|path| path.to_lowercase());
    Ok(files)
}

#[tauri::command]
pub async fn list_midi_files(dir: String) -> Result<Vec<String>, String> {
    run_blocking(move || midi_files_in(Path::new(&dir)).map_err(|e| format!("Cannot read {dir}: {e}"))).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_only_midi_files_in_name_order() {
        let dir = std::env::temp_dir().join(format!("humidi-playlist-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("nested.mid")).unwrap();
        for name in ["b.MID", "A.midi", "notes.txt"] {
            std::fs::write(dir.join(name), b"x").unwrap();
        }
        let names: Vec<String> = midi_files_in(&dir)
            .unwrap()
            .iter()
            .map(|p| Path::new(p).file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(names, ["A.midi", "b.MID"]);
    }
}

#[cfg(test)]
mod copy_tests {
    use super::*;

    #[test]
    fn copies_new_files_and_never_overwrites() {
        let root = std::env::temp_dir().join(format!("humidi-copy-{}", std::process::id()));
        let (from, to) = (root.join("from"), root.join("to"));
        std::fs::create_dir_all(&from).unwrap();
        std::fs::create_dir_all(&to).unwrap();
        std::fs::write(from.join("a.mid"), "new a").unwrap();
        std::fs::write(from.join("b.mid"), "new b").unwrap();
        std::fs::write(to.join("a.mid"), "old a").unwrap();
        let files: Vec<String> = ["a.mid", "b.mid"].iter().map(|n| from.join(n).display().to_string()).collect();

        assert_eq!(copy_midi_into(&files, &to).unwrap(), 1);
        assert_eq!(std::fs::read_to_string(to.join("a.mid")).unwrap(), "old a");
        assert_eq!(std::fs::read_to_string(to.join("b.mid")).unwrap(), "new b");
        std::fs::remove_dir_all(root).unwrap();
    }
}

#[cfg(test)]
mod take_tests {
    use super::*;

    #[test]
    fn only_a_humanized_song_is_compiled_anew_each_load() {
        assert!(!is_randomised(&PlaybackConfig::default()));
        for config in [
            PlaybackConfig { vary_timing: true, ..PlaybackConfig::default() },
            PlaybackConfig { vary_velocity: true, ..PlaybackConfig::default() },
            PlaybackConfig { enable_mistakes: true, ..PlaybackConfig::default() },
        ] {
            assert!(is_randomised(&config));
        }
    }
}

#[cfg(test)]
mod cache_tests {
    use super::{store, touch, trim};

    fn keys(cache: &[(String, u8)]) -> Vec<&str> {
        cache.iter().map(|(k, _)| k.as_str()).collect()
    }

    #[test]
    fn keeps_the_most_recently_used_songs() {
        let mut cache = Vec::new();
        store(&mut cache, "a", "a|1".into(), 1, 2);
        store(&mut cache, "b", "b|1".into(), 2, 2);
        assert_eq!(touch(&mut cache, "a|1"), Some(1));
        store(&mut cache, "c", "c|1".into(), 3, 2);
        assert_eq!(keys(&cache), ["a|1", "c|1"]);
        trim(&mut cache, 1);
        assert_eq!(keys(&cache), ["c|1"]);
    }

    #[test]
    fn replaces_the_result_made_with_old_settings() {
        let mut cache = Vec::new();
        store(&mut cache, "a", "a|1".into(), 1, 5);
        store(&mut cache, "a", "a|2".into(), 2, 5);
        assert_eq!(keys(&cache), ["a|2"]);
    }
}
