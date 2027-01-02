use std::path::Path;
use serde_json::Value;
use super::*;

#[derive(Debug, Clone, serde::Serialize)]
pub struct SaveSummary {
    pub path: String,
    pub filename: String,
    pub song_name: String,
    pub created: String,
    pub last_accessed: String,
    pub track_count: usize,
    pub note_count: usize,
    pub pedal_count: i64,
    pub tempo: f64,
    pub pedal_style: String,
    pub use_88_key_layout: bool,
    pub humanization: Vec<String>,
}

pub(crate) fn parse_save_timestamp(s: &str) -> chrono::DateTime<chrono::Utc> {
    if let Ok(d) = chrono::DateTime::parse_from_rfc3339(s) {
        return d.with_timezone(&chrono::Utc);
    }
    if let Ok(naive) = chrono::NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S%.f") {
        return naive.and_utc();
    }
    chrono::DateTime::<chrono::Utc>::MIN_UTC
}

pub(crate) fn humanization_labels(settings: &Value) -> Vec<String> {
    const FLAGS: &[(&str, &str)] = &[
        ("vary_timing", "Vary Timing"),
        ("vary_articulation", "Vary Articulation"),
        ("simulate_hands", "Simulate Hands"),
        ("enable_chord_roll", "Chord Roll"),
        ("enable_tempo_sway", "Tempo Sway"),
        ("enable_drift_correction", "Hand Drift"),
        ("enable_mistakes", "Mistake Chance"),
        ("vary_tempo", "Vary Tempo"),
    ];
    FLAGS
        .iter()
        .filter(|(key, _)| settings.get(*key).and_then(|v| v.as_bool()).unwrap_or(false))
        .map(|(_, label)| label.to_string())
        .collect()
}

pub(crate) fn build_save_summary(path: &Path, data: &Value) -> Option<SaveSummary> {
    let metadata = data.get("metadata")?.as_object()?;
    let song_name = metadata
        .get("source_midi_filename")
        .and_then(|v| v.as_str())
        .unwrap_or("Unknown MIDI")
        .to_string();
    let created = metadata
        .get("creation_timestamp")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let last_accessed = metadata
        .get("last_accessed")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| created.clone());
    let track_details = metadata.get("track_details").and_then(|v| v.as_array());
    let track_count = track_details.map(|a| a.len()).unwrap_or(0);
    let note_count = track_details
        .map(|a| {
            a.iter()
                .filter_map(|t| t.get("note_count").and_then(|v| v.as_u64()))
                .sum::<u64>() as usize
        })
        .unwrap_or(0);
    let pedal_count = metadata
        .get("compiled_pedal_count")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);

    let empty_settings = Value::Object(serde_json::Map::new());
    let settings = metadata.get("playback_settings").unwrap_or(&empty_settings);
    let tempo = settings.get("tempo").and_then(|v| v.as_f64()).unwrap_or(1.0) * 100.0;
    let pedal_style = settings
        .get("pedal_style")
        .and_then(|v| v.as_str())
        .unwrap_or("none")
        .to_string();
    let use_88_key_layout = settings
        .get("use_88_key_layout")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let humanization = humanization_labels(settings);

    Some(SaveSummary {
        path: path.to_string_lossy().to_string(),
        filename: path
            .file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_default(),
        song_name,
        created,
        last_accessed,
        track_count,
        note_count,
        pedal_count,
        tempo,
        pedal_style,
        use_88_key_layout,
        humanization,
    })
}

pub fn list_saves_logic(dir: &Path) -> Vec<SaveSummary> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("json")) {
            continue;
        }
        let Ok(content) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Ok(data) = serde_json::from_str::<Value>(&content) else {
            continue;
        };
        if validate_save_data(&data).is_err() {
            continue;
        }
        if let Some(summary) = build_save_summary(&path, &data) {
            out.push(summary);
        }
    }

    out.sort_by(|a, b| {
        parse_save_timestamp(&b.last_accessed).cmp(&parse_save_timestamp(&a.last_accessed))
    });
    out
}

#[tauri::command]
pub fn list_saves(dir: String) -> Vec<SaveSummary> {
    list_saves_logic(Path::new(&dir))
}

pub fn delete_save_logic(path: &Path) -> Result<(), String> {
    if !path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("json")) {
        return Err("Refusing to delete a file that isn't a save (.json).".to_string());
    }
    if !path.exists() {
        return Err("Save file does not exist.".to_string());
    }
    std::fs::remove_file(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_save(filepath: String) -> Result<(), String> {
    delete_save_logic(Path::new(&filepath))
}

pub(crate) fn sanitize_save_name(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    let without_ext = if trimmed.len() >= 5
        && trimmed.is_char_boundary(trimmed.len() - 5)
        && trimmed[trimmed.len() - 5..].eq_ignore_ascii_case(".json")
    {
        trimmed[..trimmed.len() - 5].trim_end()
    } else {
        trimmed
    };
    let cleaned = without_ext.trim_end_matches(['.', ' ']);
    if cleaned.is_empty() {
        return Err("New name cannot be empty.".to_string());
    }
    const INVALID: &[char] = &['<', '>', ':', '"', '/', '\\', '|', '?', '*'];
    if cleaned.chars().any(|c| INVALID.contains(&c) || c.is_control()) {
        return Err(
            "New name contains characters that aren't allowed in a filename (< > : \" / \\ | ? *)."
                .to_string(),
        );
    }
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9",
        "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.iter().any(|r| cleaned.eq_ignore_ascii_case(r)) {
        return Err(format!("'{cleaned}' is a reserved name on Windows and can't be used."));
    }
    Ok(cleaned.to_string())
}

pub fn rename_save_logic(path: &Path, new_name: &str) -> Result<String, String> {
    if !path.exists() {
        return Err("Save file does not exist.".to_string());
    }
    if !path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("json")) {
        return Err("Refusing to rename a file that isn't a save (.json).".to_string());
    }
    let cleaned = sanitize_save_name(new_name)?;
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let new_path = parent.join(format!("{cleaned}.json"));
    if new_path.exists() && new_path != path {
        let same_file = std::fs::canonicalize(&new_path)
            .ok()
            .zip(std::fs::canonicalize(path).ok())
            .is_some_and(|(a, b)| a == b);
        if !same_file {
            return Err("A save with that name already exists.".to_string());
        }
    }
    std::fs::rename(path, &new_path).map_err(|e| e.to_string())?;
    Ok(new_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn rename_save(filepath: String, new_name: String) -> Result<String, String> {
    rename_save_logic(Path::new(&filepath), &new_name)
}
