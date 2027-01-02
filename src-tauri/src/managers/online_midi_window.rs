use crate::commands::add_downloaded_midi_logic;
use crate::managers::online_midi::{
    init_script, is_allowed_navigation, DownloadOutcome, DownloadTracker, MIDI_ADDED_EVENT, MIDI_FAILED_EVENT,
    SEARCH_WINDOW_LABEL, SEARCH_WINDOW_TITLE, WINDOW_HEIGHT, WINDOW_WIDTH,
};
use crate::state::AppState;
use std::sync::{Arc, Mutex};
use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{AppHandle, Emitter, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

pub const DOWNLOAD_FAILED_MESSAGE: &str = "The MIDI could not be saved.";
const RESULT_SCRIPT_OK: &str = "window.__humidiDownloadResult && window.__humidiDownloadResult(true);";
const RESULT_SCRIPT_FAILED: &str = "window.__humidiDownloadResult && window.__humidiDownloadResult(false);";

fn report_result<R: Runtime>(app: &AppHandle<R>, ok: bool) {
    if let Some(window) = app.get_webview_window(SEARCH_WINDOW_LABEL) {
        let _ = window.eval(if ok { RESULT_SCRIPT_OK } else { RESULT_SCRIPT_FAILED });
    }
}

fn announce_failure<R: Runtime>(app: &AppHandle<R>) {
    let _ = app.emit(MIDI_FAILED_EVENT, DOWNLOAD_FAILED_MESSAGE);
    report_result(app, false);
}

pub fn handle_download<R: Runtime>(
    app: &AppHandle<R>,
    tracker: &Mutex<DownloadTracker>,
    page_url: &str,
    event: DownloadEvent<'_>,
) -> bool {
    match event {
        DownloadEvent::Requested { destination, .. } => {
            let midi_dir = match app.state::<AppState>().config_manager.lock() {
                Ok(config) => config.midi_dir.clone(),
                Err(_) => return false,
            };
            let Ok(mut tracker) = tracker.lock() else {
                return false;
            };
            match tracker.request(&midi_dir, page_url, destination) {
                Some(path) => {
                    *destination = path;
                    true
                }
                None => false,
            }
        }
        DownloadEvent::Finished { path, success, .. } => {
            let outcome = match tracker.lock() {
                Ok(mut tracker) => tracker.finish(path.as_deref(), success),
                Err(_) => DownloadOutcome::Unrelated,
            };
            match outcome {
                DownloadOutcome::Unrelated => {}
                DownloadOutcome::Failed => announce_failure(app),
                DownloadOutcome::Added(midi, origin) => {
                    let added = {
                        let state = app.state::<AppState>();
                        let library = state.library.lock().map_err(|e| e.to_string());
                        library.and_then(|library| add_downloaded_midi_logic(&library, &midi, &origin))
                    };
                    match added {
                        Ok(folder) => {
                            let _ = app.emit(MIDI_ADDED_EVENT, folder);
                            report_result(app, true);
                        }
                        Err(_) => announce_failure(app),
                    }
                }
            }
            true
        }
        _ => true,
    }
}

pub fn open_search_window<R: Runtime>(app: &AppHandle<R>, url: &str, userscript: &str) -> Result<(), String> {
    if !is_allowed_navigation(url) {
        return Err("That page is not on MuseScore.".to_string());
    }
    let parsed = url.parse::<tauri::Url>().map_err(|e| e.to_string())?;
    if let Some(window) = app.get_webview_window(SEARCH_WINDOW_LABEL) {
        window.navigate(parsed).map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }
    let tracker = Arc::new(Mutex::new(DownloadTracker::default()));
    let title_tracker = Arc::clone(&tracker);
    let download_tracker = Arc::clone(&tracker);
    let download_app = app.clone();
    WebviewWindowBuilder::new(app, SEARCH_WINDOW_LABEL, WebviewUrl::External(parsed))
        .title(SEARCH_WINDOW_TITLE)
        .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
        .initialization_script(init_script(userscript))
        .on_navigation(|url| is_allowed_navigation(url.as_str()))
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_document_title_changed(move |_, title| {
            if let Ok(mut tracker) = title_tracker.lock() {
                tracker.note_title(&title);
            }
        })
        .on_download(move |webview, event| {
            let page = webview.url().map(|u| u.to_string()).unwrap_or_default();
            handle_download(&download_app, &download_tracker, &page, event)
        })
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}
