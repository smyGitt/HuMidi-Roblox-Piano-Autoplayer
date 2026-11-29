use std::path::{Path, PathBuf};

use humidi_tauri_lib::commands::{delete_save_indexed, list_saves_indexed, rename_save_indexed};
use humidi_tauri_lib::managers::config_manager::ConfigManager;
use humidi_tauri_lib::managers::library::{is_guid_text, new_guid, Library};
use humidi_tauri_lib::state::AppState;
use serde_json::json;

fn write_midi(dir: &Path, name: &str, bytes: &[u8]) -> PathBuf {
    let path = dir.join(name);
    std::fs::write(&path, bytes).unwrap();
    path
}

fn save_body(midi: &Path, last_accessed: &str) -> String {
    json!({
        "metadata": {
            "save_id": new_guid(),
            "creation_timestamp": last_accessed,
            "last_accessed": last_accessed,
            "source_midi_filename": "song.mid",
            "track_details": [],
            "compiled_pedal_count": 0,
            "playback_settings": { "midi_file": midi.to_string_lossy() },
        },
        "compiled_events": [{"time": 0.0, "priority": 0, "action": "press", "key_char": "a"}],
    })
    .to_string()
}

fn write_save(dir: &Path, file_name: &str, midi: &Path, last_accessed: &str) -> PathBuf {
    let path = dir.join(file_name);
    std::fs::write(&path, save_body(midi, last_accessed)).unwrap();
    path
}

fn config_in(dir: &Path) -> ConfigManager {
    ConfigManager {
        save_dir: dir.join("saves"),
        midi_dir: PathBuf::new(),
        config_dir: dir.to_path_buf(),
        config_path: dir.join("config.json"),
    }
}

#[test]
fn saves_of_one_midi_keep_one_song_id_through_a_restart_rename_and_delete() {
    let dir = tempfile::tempdir().unwrap();
    let saves = dir.path().join("saves");
    std::fs::create_dir_all(&saves).unwrap();
    let midi = write_midi(dir.path(), "song.mid", b"the same midi");
    write_save(&saves, "first.json", &midi, "2026-01-01T00:00:00+00:00");
    write_save(&saves, "second.json", &midi, "2026-01-02T00:00:00+00:00");

    let before_restart = {
        let state = AppState::from_config_manager(config_in(dir.path()));
        let library = state.library.lock().unwrap();
        list_saves_indexed(&saves, &library)
    };
    assert_eq!(before_restart.len(), 2);
    assert_eq!(before_restart[0].song_id, before_restart[1].song_id);
    assert_ne!(before_restart[0].save_id, before_restart[1].save_id);

    let state = AppState::from_config_manager(config_in(dir.path()));
    let library = state.library.lock().unwrap();
    let after_restart = list_saves_indexed(&saves, &library);
    let ids = |v: &[humidi_tauri_lib::commands::SaveSummary]| {
        v.iter().map(|s| (s.filename.clone(), s.save_id.clone(), s.song_id.clone())).collect::<Vec<_>>()
    };
    assert_eq!(ids(&before_restart), ids(&after_restart));

    let second = saves.join("second.json");
    let second_id = after_restart.iter().find(|s| s.filename == "second.json").unwrap().save_id.clone();
    rename_save_indexed(&library, &second, "renamed").unwrap();
    let renamed = list_saves_indexed(&saves, &library);
    assert_eq!(renamed.iter().find(|s| s.filename == "renamed.json").unwrap().save_id, second_id);

    delete_save_indexed(&library, &saves.join("first.json")).unwrap();
    let remaining = list_saves_indexed(&saves, &library);
    assert_eq!(remaining.len(), 1);
    assert_eq!(library.saves_for_song(&remaining[0].song_id).unwrap().len(), 1);
}

#[test]
fn a_copied_save_file_gets_its_own_save_id_and_the_same_song() {
    let dir = tempfile::tempdir().unwrap();
    let saves = dir.path().join("saves");
    std::fs::create_dir_all(&saves).unwrap();
    let midi = write_midi(dir.path(), "song.mid", b"midi");
    let original = write_save(&saves, "original.json", &midi, "2026-01-01T00:00:00+00:00");
    let library = Library::open_in_memory().unwrap();
    list_saves_indexed(&saves, &library);
    std::fs::copy(&original, saves.join("copy.json")).unwrap();
    let listed = list_saves_indexed(&saves, &library);
    assert_eq!(listed.len(), 2);
    assert_ne!(listed[0].save_id, listed[1].save_id);
    assert_eq!(listed[0].song_id, listed[1].song_id);
    assert!(listed.iter().all(|s| is_guid_text(&s.save_id)));
}

#[test]
fn moving_the_save_folder_keeps_every_save_id() {
    let dir = tempfile::tempdir().unwrap();
    let old = dir.path().join("old");
    let new = dir.path().join("new");
    std::fs::create_dir_all(&old).unwrap();
    let midi = write_midi(dir.path(), "song.mid", b"midi");
    write_save(&old, "a.json", &midi, "2026-01-01T00:00:00+00:00");
    let library = Library::open_in_memory().unwrap();
    let before = list_saves_indexed(&old, &library);
    std::fs::rename(&old, &new).unwrap();
    let after = list_saves_indexed(&new, &library);
    assert_eq!(before[0].save_id, after[0].save_id);
    assert_eq!(before[0].song_id, after[0].song_id);
}
