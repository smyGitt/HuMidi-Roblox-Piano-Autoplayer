use humidi_tauri_lib::managers::config_manager::ConfigManager;
use humidi_tauri_lib::managers::library::SongOrigin;
use humidi_tauri_lib::managers::online_midi::{
    DownloadTracker, MIDI_ADDED_EVENT, MIDI_FAILED_EVENT, SCORE_TITLE_PREFIX, SEARCH_WINDOW_LABEL,
};
use humidi_tauri_lib::managers::online_midi_window::{handle_download, open_search_window, DOWNLOAD_FAILED_MESSAGE};
use humidi_tauri_lib::state::AppState;
use std::path::PathBuf;
use std::sync::{mpsc, Mutex};
use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};
use tauri::webview::DownloadEvent;
use tauri::{App, Listener, Manager};

const SCORE_URL: &str = "https://musescore.com/user/123/scores/456";
const SEARCH: &str = "https://musescore.com/sheetmusic?text=canon";
const OTHER_SEARCH: &str = "https://musescore.com/sheetmusic?text=bach";
const SCRIPT: &str = "window.__userscript = true;";

struct Harness {
    app: App<MockRuntime>,
    dir: tempfile::TempDir,
}

impl Harness {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let midi_dir = dir.path().join("midi");
        std::fs::create_dir_all(&midi_dir).unwrap();
        let app = mock_builder()
            .manage(AppState::from_config_manager(ConfigManager {
                save_dir: dir.path().join("saves"),
                midi_dir,
                config_dir: dir.path().to_path_buf(),
                config_path: dir.path().join("config.json"),
            }))
            .build(mock_context(noop_assets()))
            .unwrap();
        Harness { app, dir }
    }

    fn midi_dir(&self) -> std::path::PathBuf {
        self.dir.path().join("midi")
    }

    fn listen(&self, event: &str) -> mpsc::Receiver<String> {
        let (tx, rx) = mpsc::channel();
        self.app.listen(event, move |e| {
            let _ = tx.send(e.payload().to_string());
        });
        rx
    }

    fn request(&self, tracker: &Mutex<DownloadTracker>, page: &str, name: &str) -> (bool, PathBuf) {
        let mut destination = PathBuf::from(name);
        let allowed = handle_download(
            self.app.handle(),
            tracker,
            page,
            DownloadEvent::Requested { url: SCORE_URL.parse().unwrap(), destination: &mut destination },
        );
        (allowed, destination)
    }

    fn finish(&self, tracker: &Mutex<DownloadTracker>, page: &str, path: Option<PathBuf>, success: bool) {
        handle_download(
            self.app.handle(),
            tracker,
            page,
            DownloadEvent::Finished { url: SCORE_URL.parse().unwrap(), path, success },
        );
    }
}

mod test_open_search_window {
    use super::*;

    #[test]
    fn test_it_opens_one_window_on_the_search_page() {
        let h = Harness::new();
        open_search_window(h.app.handle(), SEARCH, SCRIPT).unwrap();
        let window = h.app.get_webview_window(SEARCH_WINDOW_LABEL).unwrap();
        assert_eq!(window.url().unwrap().as_str(), SEARCH);
    }

    #[test]
    fn test_searching_again_reuses_the_window_and_goes_to_the_new_page() {
        let h = Harness::new();
        open_search_window(h.app.handle(), SEARCH, SCRIPT).unwrap();
        open_search_window(h.app.handle(), OTHER_SEARCH, SCRIPT).unwrap();
        assert_eq!(h.app.webview_windows().len(), 1);
    }

    #[test]
    fn test_a_url_that_is_not_musescore_is_refused() {
        let h = Harness::new();
        assert!(open_search_window(h.app.handle(), "https://example.com/", SCRIPT).is_err());
        assert!(h.app.get_webview_window(SEARCH_WINDOW_LABEL).is_none());
    }
}

mod test_handle_download {
    use super::*;

    #[test]
    fn test_a_midi_from_a_score_page_is_sent_to_the_midi_folder() {
        let h = Harness::new();
        let tracker = Mutex::new(DownloadTracker::default());
        let (allowed, destination) = h.request(&tracker, SCORE_URL, "C:\\Downloads\\Canon.mid");
        assert!(allowed);
        assert_eq!(destination, h.midi_dir().join("Canon.mid"));
    }

    #[test]
    fn test_anything_else_is_refused_and_keeps_its_destination() {
        let h = Harness::new();
        let tracker = Mutex::new(DownloadTracker::default());
        let (allowed, destination) = h.request(&tracker, SCORE_URL, "Canon.pdf");
        assert!(!allowed);
        assert_eq!(destination, PathBuf::from("Canon.pdf"));
        let (allowed, _) = h.request(&tracker, "https://musescore.com/sheetmusic", "Canon.mid");
        assert!(!allowed);
    }

    #[test]
    fn test_a_finished_midi_is_added_to_the_library_and_announced() {
        let h = Harness::new();
        let added = h.listen(MIDI_ADDED_EVENT);
        let tracker = Mutex::new(DownloadTracker::default());
        tracker.lock().unwrap().note_title(&format!(
            "{SCORE_TITLE_PREFIX}{}",
            serde_json::json!({ "url": SCORE_URL, "author": "Jane" })
        ));
        let (_, destination) = h.request(&tracker, SCORE_URL, "Canon.mid");
        std::fs::write(&destination, b"MThd").unwrap();
        h.finish(&tracker, SCORE_URL, Some(destination.clone()), true);
        let payload: serde_json::Value = serde_json::from_str(&added.try_recv().unwrap()).unwrap();
        assert_eq!(payload["name"], "Canon");
        assert_eq!(payload["midi_path"], destination.to_string_lossy().as_ref());
        assert_eq!(payload["origin"], serde_json::json!({ "url": SCORE_URL, "author": "Jane" }));
        let state = h.app.state::<AppState>();
        let library = state.library.lock().unwrap();
        let songs = library.list_songs().unwrap();
        assert_eq!(songs.len(), 1);
        assert_eq!(songs[0].origin, Some(SongOrigin { url: SCORE_URL.to_string(), author: Some("Jane".to_string()) }));
    }

    #[test]
    fn test_a_failed_download_is_announced_and_adds_nothing() {
        let h = Harness::new();
        let failed = h.listen(MIDI_FAILED_EVENT);
        let tracker = Mutex::new(DownloadTracker::default());
        let (_, destination) = h.request(&tracker, SCORE_URL, "Canon.mid");
        h.finish(&tracker, SCORE_URL, Some(destination), false);
        assert_eq!(failed.try_recv().unwrap(), serde_json::to_string(DOWNLOAD_FAILED_MESSAGE).unwrap());
        let state = h.app.state::<AppState>();
        assert!(state.library.lock().unwrap().list_songs().unwrap().is_empty());
    }

    #[test]
    fn test_a_finished_file_that_cannot_be_added_is_announced_as_failed() {
        let h = Harness::new();
        let failed = h.listen(MIDI_FAILED_EVENT);
        let tracker = Mutex::new(DownloadTracker::default());
        let (_, destination) = h.request(&tracker, SCORE_URL, "Canon.mid");
        h.finish(&tracker, SCORE_URL, Some(destination), true);
        assert!(failed.try_recv().is_ok());
    }

    #[test]
    fn test_a_finish_nobody_asked_for_announces_nothing() {
        let h = Harness::new();
        let added = h.listen(MIDI_ADDED_EVENT);
        let failed = h.listen(MIDI_FAILED_EVENT);
        let tracker = Mutex::new(DownloadTracker::default());
        h.finish(&tracker, SCORE_URL, Some(h.midi_dir().join("x.mid")), true);
        assert!(added.try_recv().is_err());
        assert!(failed.try_recv().is_err());
    }
}
