use humidi_tauri_lib::managers::config_manager::ConfigManager;
use humidi_tauri_lib::state::AppState;
use humidi_tauri_lib::invoke_handler;
use serde_json::{json, Value};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, INVOKE_KEY};
use tauri::webview::InvokeRequest;
use tauri::{App, WebviewWindow, WebviewWindowBuilder};

const NO_SUCH_COMMAND: &str = "no_such_command";
const TICKS_PER_BEAT: u16 = 480;
const NOTE_PITCH: u8 = 60;
const NOTE_VELOCITY: u8 = 64;
const SAVED_TEMPO: f64 = 0.8;
const UPDATER_PLUGIN: &str = "updater";
const UPDATER_TEST_PUBKEY: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEJFOTNFQzlENTVEMUQ1MDAKUldRQTFkRlZuZXlUdnJRRi8wam82YlFjc3hEbHo5Y21QNnZHV2xGWkUyNCtmM09NYkVEVFF0WHYK";

fn context_with_updater() -> tauri::Context<tauri::test::MockRuntime> {
    let mut context = mock_context(noop_assets());
    context.config_mut().plugins.0.insert(
        UPDATER_PLUGIN.to_string(),
        json!({ "pubkey": UPDATER_TEST_PUBKEY, "endpoints": [] }),
    );
    context
}

struct Harness {
    _app: App<tauri::test::MockRuntime>,
    window: WebviewWindow<tauri::test::MockRuntime>,
    _dir: tempfile::TempDir,
}

impl Harness {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let app = mock_builder()
            .invoke_handler(invoke_handler())
            .plugin(tauri_plugin_updater::Builder::new().build())
            .manage(AppState::from_config_manager(ConfigManager {
                save_dir: dir.path().join("saves"),
                midi_dir: std::path::PathBuf::new(),
                config_dir: dir.path().to_path_buf(),
                config_path: dir.path().join("config.json"),
            }))
            .build(context_with_updater())
            .unwrap();
        let window = WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .unwrap();
        Harness {
            _app: app,
            window,
            _dir: dir,
        }
    }

    fn dir(&self) -> &std::path::Path {
        self._dir.path()
    }

    fn invoke(&self, cmd: &str, body: Value) -> Result<Value, Value> {
        let request = InvokeRequest {
            cmd: cmd.to_string(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: self.window.url().unwrap(),
            body: InvokeBody::Json(body),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        };
        get_ipc_response(&self.window, request).map(|response| match response {
            InvokeResponseBody::Json(text) => serde_json::from_str(&text).unwrap(),
            InvokeResponseBody::Raw(_) => Value::Null,
        })
    }
}

fn is_not_found(error: &Value) -> bool {
    error.to_string().contains("not found")
}

#[test]
fn a_command_that_does_not_exist_is_refused_as_not_found() {
    let harness = Harness::new();
    let error = harness.invoke(NO_SUCH_COMMAND, json!({})).unwrap_err();
    assert!(is_not_found(&error), "{error}");
}

#[test]
fn forward_key_is_registered_and_takes_code_and_pressed_the_way_the_frontend_sends_them() {
    let harness = Harness::new();
    harness.invoke("start_binding", json!({})).unwrap();
    harness
        .invoke("forward_key", json!({ "code": "KeyG", "pressed": true }))
        .unwrap();
    assert_eq!(harness.invoke("get_hotkeys", json!({})).unwrap(), json!(["G", "Ctrl+S"]));
}

#[test]
fn forward_key_ignores_a_code_with_no_hotkey_meaning() {
    let harness = Harness::new();
    assert_eq!(
        harness.invoke("forward_key", json!({ "code": "NumpadEnter", "pressed": true })),
        Ok(Value::Null)
    );
    assert_eq!(harness.invoke("get_hotkeys", json!({})).unwrap(), json!(["F6", "Ctrl+S"]));
}

#[test]
fn forward_key_refuses_a_request_missing_its_arguments_without_calling_it_unknown() {
    let harness = Harness::new();
    let error = harness.invoke("forward_key", json!({})).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn the_other_hotkey_commands_are_registered() {
    let harness = Harness::new();
    assert_eq!(harness.invoke("start_save_binding", json!({})), Ok(Value::Null));
    harness
        .invoke("forward_key", json!({ "code": "KeyD", "pressed": true }))
        .unwrap();
    assert_eq!(harness.invoke("get_hotkeys", json!({})).unwrap(), json!(["F6", "D"]));
}

#[test]
fn start_playback_takes_a_start_time_and_still_requires_compiled_notes() {
    let harness = Harness::new();
    let error = harness
        .invoke("start_playback", json!({ "config": {}, "startTime": 4.0 }))
        .unwrap_err();
    assert!(error.to_string().contains("must be compiled"), "{error}");
}

#[test]
fn start_playback_refuses_a_request_without_a_start_time() {
    let harness = Harness::new();
    let error = harness.invoke("start_playback", json!({ "config": {} })).unwrap_err();
    assert!(error.to_string().contains("startTime"), "{error}");
}

fn write_midi_with_one_note(path: &std::path::Path) {
    use midly::num::{u15, u28, u4, u7};
    use midly::{Format, Header, MidiMessage, Smf, Timing, TrackEvent, TrackEventKind};

    let channel = u4::from(0);
    let track = vec![
        TrackEvent {
            delta: u28::from(0),
            kind: TrackEventKind::Midi {
                channel,
                message: MidiMessage::NoteOn {
                    key: u7::from(NOTE_PITCH),
                    vel: u7::from(NOTE_VELOCITY),
                },
            },
        },
        TrackEvent {
            delta: u28::from(u32::from(TICKS_PER_BEAT)),
            kind: TrackEventKind::Midi {
                channel,
                message: MidiMessage::NoteOff {
                    key: u7::from(NOTE_PITCH),
                    vel: u7::from(0),
                },
            },
        },
    ];
    let smf = Smf {
        header: Header::new(Format::Parallel, Timing::Metrical(u15::from(TICKS_PER_BEAT))),
        tracks: vec![track],
    };
    let mut bytes = Vec::new();
    smf.write(&mut bytes).unwrap();
    std::fs::write(path, bytes).unwrap();
}

fn write_save_pointing_at(dir: &std::path::Path, midi: &std::path::Path) -> std::path::PathBuf {
    let save = json!({
        "metadata": {
            "playback_settings": {
                "midi_file": midi.to_string_lossy(),
                "tempo": SAVED_TEMPO,
                "pedal_style": "harmonic",
            },
            "track_details": [{ "index": 0, "name": "Track 0", "note_count": 1, "role": "Left Hand" }],
            "compiled_pedal_count": 0,
        },
        "compiled_events": [
            { "time": 0.0, "priority": 2, "action": "press", "key_char": "a", "pitch": NOTE_PITCH, "velocity": NOTE_VELOCITY },
        ],
    });
    let path = dir.join("song.json");
    std::fs::write(&path, save.to_string()).unwrap();
    path
}

#[test]
fn load_save_for_edit_returns_the_plan_the_frontend_reads() {
    let harness = Harness::new();
    let midi = harness._dir.path().join("song.mid");
    write_midi_with_one_note(&midi);
    let save = write_save_pointing_at(harness._dir.path(), &midi);

    let plan = harness
        .invoke("load_save_for_edit", json!({ "filepath": save.to_string_lossy() }))
        .unwrap();

    assert_eq!(plan["midi_file"], json!(midi.to_string_lossy()));
    assert_eq!(plan["settings"]["tempo"], json!(SAVED_TEMPO));
    assert_eq!(plan["settings"]["pedal_style"], json!("harmonic"));
    assert_eq!(
        plan["tracks"],
        json!([{ "index": 0, "role": "Left Hand", "name": "Track 0", "note_count": 1 }])
    );
    assert_eq!(plan["legacy_pedal_thresholds"], json!(false));
}

#[test]
fn load_save_for_edit_explains_a_save_whose_midi_file_has_moved() {
    let harness = Harness::new();
    let missing = harness._dir.path().join("gone.mid");
    let save = write_save_pointing_at(harness._dir.path(), &missing);

    let error = harness
        .invoke("load_save_for_edit", json!({ "filepath": save.to_string_lossy() }))
        .unwrap_err();

    assert!(error.to_string().contains("gone.mid"), "{error}");
    assert!(error.to_string().contains("was not found"), "{error}");
}

#[test]
fn load_save_for_edit_refuses_a_request_without_its_filepath_without_calling_it_unknown() {
    let harness = Harness::new();
    let error = harness.invoke("load_save_for_edit", json!({})).unwrap_err();
    assert!(error.to_string().contains("filepath"), "{error}");
}

#[test]
fn write_text_file_is_registered_and_takes_path_and_contents_the_way_the_frontend_sends_them() {
    let harness = Harness::new();
    let path = harness._dir.path().join("sheet.txt");
    harness
        .invoke(
            "write_text_file",
            json!({ "path": path.to_string_lossy(), "contents": "t y u" }),
        )
        .unwrap();
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "t y u");
}

#[test]
fn write_text_file_refuses_a_request_missing_its_arguments_without_calling_it_unknown() {
    let harness = Harness::new();
    let error = harness.invoke("write_text_file", json!({})).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn read_image_data_url_is_registered_and_returns_a_data_url_for_the_path_the_frontend_sends() {
    let harness = Harness::new();
    let path = harness._dir.path().join("pic.png");
    std::fs::write(&path, [0u8, 1, 2]).unwrap();
    let result = harness
        .invoke("read_image_data_url", json!({ "path": path.to_string_lossy() }))
        .unwrap();
    assert_eq!(result, json!("data:image/png;base64,AAEC"));
}

#[test]
fn read_image_data_url_refuses_a_request_missing_its_path_without_calling_it_unknown() {
    let harness = Harness::new();
    let error = harness.invoke("read_image_data_url", json!({})).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

fn put_existing_save(harness: &Harness, name: &str) {
    let saves = harness._dir.path().join("saves");
    std::fs::create_dir_all(&saves).unwrap();
    std::fs::write(saves.join(format!("{name}.json")), "x").unwrap();
}

#[test]
fn check_save_name_refuses_a_taken_name_when_overwriting_is_off() {
    let harness = Harness::new();
    put_existing_save(&harness, "taken");
    let error = harness
        .invoke("check_save_name", json!({ "name": "taken", "overwrite": false }))
        .unwrap_err();
    assert!(error.to_string().contains("already exists"), "{error}");
}

#[test]
fn check_save_name_accepts_a_taken_name_when_overwriting_is_on() {
    let harness = Harness::new();
    put_existing_save(&harness, "taken");
    let cleaned = harness
        .invoke("check_save_name", json!({ "name": " taken ", "overwrite": true }))
        .unwrap();
    assert_eq!(cleaned, json!("taken"));
}

#[test]
fn check_save_name_refuses_a_request_without_the_overwrite_flag_without_calling_it_unknown() {
    let harness = Harness::new();
    let error = harness.invoke("check_save_name", json!({ "name": "x" })).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn saves_keep_one_save_id_through_list_rename_and_delete_over_ipc() {
    let harness = Harness::new();
    let saves = harness.dir().join("saves");
    std::fs::create_dir_all(&saves).unwrap();
    let midi = harness.dir().join("song.mid");
    std::fs::write(&midi, b"midi bytes").unwrap();
    let save = json!({
        "metadata": {
            "creation_timestamp": "2026-01-01T00:00:00+00:00",
            "last_accessed": "2026-01-01T00:00:00+00:00",
            "source_midi_filename": "song.mid",
            "track_details": [],
            "compiled_pedal_count": 0,
            "playback_settings": { "midi_file": midi.to_string_lossy() },
        },
        "compiled_events": [{"time": 0.0, "priority": 0, "action": "press", "key_char": "a"}],
    });
    let path = saves.join("before.json");
    std::fs::write(&path, save.to_string()).unwrap();
    let dir = saves.to_string_lossy().to_string();

    let listed = harness.invoke("list_saves", json!({ "dir": dir })).unwrap();
    let save_id = listed[0]["save_id"].as_str().unwrap().to_string();
    let song_id = listed[0]["song_id"].as_str().unwrap().to_string();
    assert_eq!(save_id.len(), 36);
    assert_eq!(song_id.len(), 36);

    let renamed = harness
        .invoke("rename_save", json!({ "filepath": path.to_string_lossy(), "newName": "after" }))
        .unwrap();
    let listed = harness.invoke("list_saves", json!({ "dir": dir })).unwrap();
    assert_eq!(listed[0]["save_id"], save_id);
    assert_eq!(listed[0]["filename"], "after.json");

    harness
        .invoke("delete_save", json!({ "filepath": renamed }))
        .unwrap();
    assert_eq!(harness.invoke("list_saves", json!({ "dir": dir })).unwrap(), json!([]));
}

#[test]
fn song_thumbnails_are_set_read_and_cleared_over_ipc_with_the_frontend_argument_names() {
    let harness = Harness::new();
    let midi = harness.dir().join("song.mid");
    std::fs::write(&midi, b"midi bytes").unwrap();
    let image = harness.dir().join("cover.png");
    std::fs::write(&image, b"png bytes").unwrap();
    let midi_path = midi.to_string_lossy().to_string();

    assert_eq!(harness.invoke("get_song_thumbnail", json!({ "midiPath": midi_path })).unwrap(), Value::Null);

    let set = harness
        .invoke(
            "set_song_thumbnail",
            json!({ "midiPath": midi_path, "imagePath": image.to_string_lossy() }),
        )
        .unwrap();
    assert!(set.as_str().unwrap().starts_with("data:image/png;base64,"));
    assert_eq!(harness.invoke("get_song_thumbnail", json!({ "midiPath": midi_path })).unwrap(), set);
    assert!(harness.dir().join("thumbnails").exists());

    let cleared = harness
        .invoke("set_song_thumbnail", json!({ "midiPath": midi_path, "imagePath": null }))
        .unwrap();
    assert_eq!(cleared, Value::Null);
    assert_eq!(harness.invoke("get_song_thumbnail", json!({ "midiPath": midi_path })).unwrap(), Value::Null);
}

#[test]
fn song_thumbnails_by_id_are_registered_and_use_the_frontend_argument_name() {
    let harness = Harness::new();
    assert_eq!(
        harness.invoke("get_song_thumbnails", json!({ "songIds": ["no-such-song"] })).unwrap(),
        json!({})
    );
}

#[test]
fn setting_a_thumbnail_by_song_id_is_registered_and_rejects_an_unknown_song() {
    let harness = Harness::new();
    let error = harness
        .invoke("set_song_thumbnail_by_id", json!({ "songId": "no-such-song", "imagePath": null }))
        .unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn setting_a_cropped_thumbnail_is_registered_and_uses_the_frontend_argument_names() {
    let harness = Harness::new();
    let error = harness
        .invoke(
            "set_song_thumbnail_from_png_data_url",
            json!({ "songId": "no-such-song", "dataUrl": "data:image/png;base64,AAAA" }),
        )
        .unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn setting_a_cropped_thumbnail_by_midi_path_is_registered_and_stores_it() {
    let harness = Harness::new();
    let midi = harness.dir().join("song.mid");
    std::fs::write(&midi, b"midi bytes").unwrap();
    let midi_path = midi.to_string_lossy().to_string();
    let data_url = "data:image/png;base64,AAEC";
    let set = harness
        .invoke(
            "set_song_thumbnail_from_png_data_url_for_midi",
            json!({ "midiPath": midi_path, "dataUrl": data_url }),
        )
        .unwrap();
    assert_eq!(set, json!(data_url));
    assert_eq!(harness.invoke("get_song_thumbnail", json!({ "midiPath": midi_path })).unwrap(), set);
}

#[test]
fn a_thumbnail_request_for_a_missing_midi_file_is_an_error_over_ipc() {
    let harness = Harness::new();
    let error = harness
        .invoke("get_song_thumbnail", json!({ "midiPath": harness.dir().join("none.mid").to_string_lossy() }))
        .unwrap_err();
    assert!(!is_not_found(&error), "{error}");
}

#[test]
fn song_folder_commands_are_registered_and_use_the_frontend_argument_names() {
    let harness = Harness::new();
    let created = harness.invoke("create_song_folder", json!({})).unwrap();
    let song_id = created["song_id"].as_str().unwrap().to_string();
    assert_eq!(created["name"], "New folder");
    assert!(created["midi_path"].is_null());
    assert_eq!(created["source"], "midi");
    let listed = harness.invoke("list_song_folders", json!({})).unwrap();
    assert!(listed.as_array().unwrap().iter().any(|s| s["song_id"] == song_id.as_str()));
    let error = harness
        .invoke("set_song_midi", json!({ "songId": song_id, "midiPath": harness.dir().join("none.mid").to_string_lossy() }))
        .unwrap_err();
    assert!(!is_not_found(&error), "{error}");
    let renamed = harness.invoke("rename_song", json!({ "songId": song_id, "name": "Renamed" })).unwrap();
    assert_eq!(renamed["name"], "Renamed");
    harness.invoke("delete_song_folder", json!({ "songId": song_id })).unwrap();
    let after = harness.invoke("list_song_folders", json!({})).unwrap();
    assert!(!after.as_array().unwrap().iter().any(|s| s["song_id"] == song_id.as_str()));
}

#[test]
fn text_sheet_song_commands_are_registered_and_use_the_frontend_argument_names() {
    let harness = Harness::new();
    let created = harness
        .invoke("create_text_sheet_song", json!({ "name": "Sheet", "sheetText": "[tu] w e", "bpm": 90.0 }))
        .unwrap();
    let song_id = created["song_id"].as_str().unwrap().to_string();
    assert_eq!(created["source"], "text_sheet");
    assert!(created["midi_path"].is_null());
    let sheet = harness.invoke("get_song_sheet", json!({ "songId": song_id })).unwrap();
    assert_eq!(sheet["text"], "[tu] w e");
    assert_eq!(sheet["bpm"], 90.0);
    let listed = harness.invoke("list_song_folders", json!({})).unwrap();
    let entry = listed.as_array().unwrap().iter().find(|s| s["song_id"] == song_id.as_str()).unwrap();
    assert_eq!(entry["source"], "text_sheet");
}

#[cfg(not(target_os = "macos"))]
#[test]
fn accessibility_commands_are_registered_and_report_granted_off_macos() {
    let harness = Harness::new();
    assert_eq!(harness.invoke("check_accessibility_permission", json!({})).unwrap(), json!("granted"));
    assert_eq!(harness.invoke("request_accessibility_permission", json!({})).unwrap(), json!("granted"));
    assert_eq!(harness.invoke("open_accessibility_settings", json!({})).unwrap(), Value::Null);
}

#[test]
fn open_online_midi_is_registered_and_wants_a_midi_folder_first() {
    let harness = Harness::new();
    let error = harness.invoke("open_online_midi", json!({})).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
    assert!(error.to_string().contains("Choose a MIDI folder in Settings"), "{error}");
}

#[test]
fn open_online_midi_reports_a_missing_bundled_script_once_the_folder_is_set() {
    let harness = Harness::new();
    let midi_dir = harness.dir().join("midi");
    std::fs::create_dir_all(&midi_dir).unwrap();
    harness
        .invoke("set_midi_dir", json!({ "path": midi_dir.to_string_lossy() }))
        .unwrap();
    let missing = harness.invoke("open_online_midi", json!({})).unwrap_err();
    assert!(missing.to_string().contains("download script"), "{missing}");
}

#[test]
fn install_app_update_is_registered_and_needs_the_confirmed_version() {
    let harness = Harness::new();
    let error = harness.invoke("install_app_update", json!({})).unwrap_err();
    assert!(!is_not_found(&error), "{error}");
    assert!(error.to_string().contains("version"), "{error}");
}

#[test]
fn install_app_update_refuses_instead_of_installing_when_no_update_source_is_configured() {
    let harness = Harness::new();
    let error = harness.invoke("install_app_update", json!({ "version": "v9.9.9" })).unwrap_err();
    assert!(!error.to_string().is_empty());
}
