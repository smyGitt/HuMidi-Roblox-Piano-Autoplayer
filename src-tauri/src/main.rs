// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    humidi_tauri_lib::prepare_webview();
    humidi_tauri_lib::run()
}
