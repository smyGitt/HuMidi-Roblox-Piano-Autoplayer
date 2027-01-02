use crate::core::midi::KeyMapper;
use crate::core::midi::TempoMap;
use crate::core::models::Note;
use crate::core::translator::VirtualPianoFormat;
use super::*;

/// What the page is told when there is no MuseScore to convert with.
pub const MUSESCORE_MISSING: &str = "MUSESCORE_MISSING";

/// Where to look: the usual install folders on Windows, which are not on
/// `PATH`, then the names the program goes by on `PATH`.
fn musescore_candidates(program_files: Option<&str>) -> Vec<String> {
    let mut found = Vec::new();
    if let Some(root) = program_files {
        for (folder, exe) in [("MuseScore 4", "MuseScore4.exe"), ("MuseScore Studio 4", "MuseScore4.exe"), ("MuseScore 3", "MuseScore3.exe")] {
            found.push(format!("{root}\\{folder}\\bin\\{exe}"));
        }
    }
    found.extend(["mscore", "musescore", "MuseScore4", "MuseScore3", "mscore3"].map(String::from));
    found
}

/// Converts a MIDI file to MusicXML with MuseScore.
#[tauri::command]
pub async fn sheet_musicxml(midi_path: String) -> Result<String, String> {
    run_blocking(move || {
        let out = std::env::temp_dir().join(format!("humidi-sheet-{}.musicxml", std::process::id()));
        // Without this, a failed conversion could show the previous song's sheet.
        let _ = std::fs::remove_file(&out);
        let program_files = if cfg!(windows) { std::env::var("ProgramFiles").ok() } else { None };
        let status = musescore_candidates(program_files.as_deref())
            .into_iter()
            .find_map(|program| match crate::core::host::command(&program).arg(&midi_path).arg("-o").arg(&out).status() {
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
                other => Some(other),
            })
            .ok_or_else(|| MUSESCORE_MISSING.to_string())?
            .map_err(|e| format!("Cannot run MuseScore: {e}"))?;
        if !status.success() {
            return Err(format!("MuseScore failed: {status}"));
        }
        std::fs::read_to_string(&out).map_err(|e| format!("Cannot read the sheet: {e}"))
    })
    .await
}

#[tauri::command]
pub fn translate_sheet_to_notes(
    sheet_text: String,
    bpm: f64,
    use_88_key_layout: bool,
) -> Result<Vec<Note>, String> {
    let key_mapper = KeyMapper::new(use_88_key_layout);
    Ok(VirtualPianoFormat::parse(&sheet_text, bpm, &key_mapper))
}

#[tauri::command]
pub fn notes_to_sheet(
    notes: Vec<Note>,
    use_88_key_layout: bool,
    tempo_events: Vec<(f64, u32)>,
    time_signatures: Vec<(f64, u8, u8)>,
) -> Result<String, String> {
    let key_mapper = KeyMapper::new(use_88_key_layout);
    let tempo_map = TempoMap::new(tempo_events, time_signatures);
    Ok(VirtualPianoFormat::serialize(&notes, &key_mapper, &tempo_map))
}
