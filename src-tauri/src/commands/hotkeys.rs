use serde_json::Value;
use crate::core::keyboard_driver::Platform;
use crate::managers::hotkey_manager::dom_code_to_raw;
use crate::managers::hotkey_manager::rdev_key_to_raw;
use crate::managers::hotkey_manager::HotkeyAction;
use crate::managers::hotkey_manager::HotkeyEvent;
use crate::managers::hotkey_manager::RawKey;
use crate::managers::hotkey_manager::PLAYBACK_HOTKEY_CONFIG_KEY;
use crate::managers::hotkey_manager::SAVE_HOTKEY_CONFIG_KEY;
use crate::managers::keyboard_hook::active_hook;
use crate::managers::keyboard_hook::rdev_hook_runs_on;
use crate::managers::keyboard_hook::HookSource;
use crate::managers::keyboard_hook::ACTIVE_DEVICES;
use crate::state::AppState;
use tauri::Emitter;
use tauri::Manager;
use tauri::State;
use super::*;

pub(crate) fn hotkey_event_to_channel_payload(event: &HotkeyEvent) -> (&'static str, serde_json::Value) {
    match event {
        HotkeyEvent::BoundUpdated(s) => ("hotkey_bound_updated", serde_json::json!(s)),
        HotkeyEvent::BoundSaveUpdated(s) => ("hotkey_bound_save_updated", serde_json::json!(s)),
        HotkeyEvent::ToggleRequested => ("hotkey_toggle_requested", Value::Null),
        HotkeyEvent::SaveRequested => ("hotkey_save_requested", Value::Null),
        HotkeyEvent::ActionBound(action, s) => {
            ("hotkey_action_bound", serde_json::json!([action.id(), s]))
        }
        HotkeyEvent::ActionRequested(action) => ("hotkey_action_requested", serde_json::json!(action.id())),
    }
}

pub fn hotkey_config_patch(event: &HotkeyEvent) -> Option<Value> {
    match event {
        HotkeyEvent::BoundUpdated(text) => Some(serde_json::json!({ PLAYBACK_HOTKEY_CONFIG_KEY: text })),
        HotkeyEvent::BoundSaveUpdated(text) => Some(serde_json::json!({ SAVE_HOTKEY_CONFIG_KEY: text })),
        HotkeyEvent::ActionBound(action, text) => {
            Some(serde_json::json!({ action.config_key(): text }))
        }
        _ => None,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeySource {
    GlobalHook,
    Page,
}

pub fn key_from_rdev_event(event_type: &rdev::EventType) -> Option<(RawKey, bool)> {
    match event_type {
        rdev::EventType::KeyPress(k) => rdev_key_to_raw(*k).map(|r| (r, true)),
        rdev::EventType::KeyRelease(k) => rdev_key_to_raw(*k).map(|r| (r, false)),
        _ => None,
    }
}

pub fn deliver_key(
    state: &AppState,
    raw: RawKey,
    is_press: bool,
    source: KeySource,
) -> Vec<HotkeyEvent> {
    match source {
        KeySource::GlobalHook => state.hook_seen.record(raw, is_press),
        KeySource::Page => {
            if state.hook_seen.is_duplicate(raw, is_press) {
                return if state.hook_seen.take_suppressed_save(raw, is_press) {
                    vec![HotkeyEvent::SaveRequested]
                } else {
                    Vec::new()
                };
            }
        }
    }
    if state.injected_echoes.consume(raw, is_press) {
        return Vec::new();
    }
    let Ok(mut mgr) = state.hotkey_manager.lock() else {
        return Vec::new();
    };
    if !is_press {
        mgr.on_release(raw);
        return Vec::new();
    }
    let mut events = mgr.on_press(raw);
    drop(mgr);
    if source == KeySource::GlobalHook && events.contains(&HotkeyEvent::SaveRequested) {
        events.retain(|event| *event != HotkeyEvent::SaveRequested);
        state.hook_seen.mark_save_suppressed(raw, is_press);
    }
    for event in &events {
        if let Some(patch) = hotkey_config_patch(event) {
            let _ = patch_app_config(state, &patch);
        }
    }
    events
}

pub fn emit_hotkey_events<R: tauri::Runtime>(app: &tauri::AppHandle<R>, events: &[HotkeyEvent]) {
    for event in events {
        let (channel, payload) = hotkey_event_to_channel_payload(event);
        let _ = app.emit(channel, payload);
    }
}

#[tauri::command]
pub fn forward_key<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    state: State<AppState>,
    code: String,
    pressed: bool,
) -> Result<(), String> {
    let Some(raw) = dom_code_to_raw(&code) else {
        return Ok(());
    };
    let events = deliver_key(&state, raw, pressed, KeySource::Page);
    emit_hotkey_events(&app, &events);
    Ok(())
}

#[tauri::command]
pub fn get_hotkeys(state: State<AppState>) -> Result<(String, String), String> {
    let mgr = state.hotkey_manager.lock().map_err(|e| e.to_string())?;
    Ok((mgr.format_hotkey_string(), mgr.format_save_hotkey_string()))
}

#[tauri::command]
pub fn get_action_hotkeys(state: State<AppState>) -> Result<Vec<String>, String> {
    let mgr = state.hotkey_manager.lock().map_err(|e| e.to_string())?;
    Ok(HotkeyAction::ALL.iter().map(|&a| mgr.format_action_hotkey(a)).collect())
}

#[tauri::command]
pub fn start_action_binding(state: State<AppState>, action: String) -> Result<(), String> {
    let action = HotkeyAction::from_id(&action).ok_or_else(|| format!("unknown hotkey: {action}"))?;
    state
        .hotkey_manager
        .lock()
        .map_err(|e| e.to_string())?
        .start_action_binding(action);
    Ok(())
}

pub fn handle_hook_event<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    event_type: &rdev::EventType,
) {
    let Some((raw, is_press)) = key_from_rdev_event(event_type) else {
        return;
    };
    handle_source_key(
        app,
        HookSource::Rdev,
        raw,
        is_press,
        Platform::current(),
        ACTIVE_DEVICES.count(),
    );
}

pub fn source_is_active(state: &AppState, source: HookSource, platform: Platform, device_count: usize) -> bool {
    let active = match state.app_config.lock() {
        Ok(config) => active_hook(platform, &config, device_count),
        Err(_) => HookSource::Rdev,
    };
    active == source
}

pub fn handle_source_key<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    source: HookSource,
    raw: RawKey,
    is_press: bool,
    platform: Platform,
    device_count: usize,
) {
    let state = app.state::<AppState>();
    if !source_is_active(&state, source, platform, device_count) {
        return;
    }
    let events = deliver_key(&state, raw, is_press, KeySource::GlobalHook);
    emit_hotkey_events(app, &events);
}

pub fn handle_device_key<R: tauri::Runtime>(app: &tauri::AppHandle<R>, raw: RawKey, is_press: bool) {
    if let Ok(echo) = app.state::<AppState>().live_echo.lock() {
        if let Some(sender) = echo.as_ref() {
            let _ = sender.sender.send(crate::core::live_echo::Message::Key(raw, is_press));
        }
    }
    handle_source_key(
        app,
        HookSource::KeyboardDevices,
        raw,
        is_press,
        Platform::current(),
        ACTIVE_DEVICES.count(),
    );
}

pub fn spawn_hotkey_listener(app: tauri::AppHandle) {
    #[cfg(target_os = "linux")]
    {
        let device_app = app.clone();
        crate::managers::keyboard_device_reader::spawn(std::sync::Arc::new(move |raw, pressed| {
            handle_device_key(&device_app, raw, pressed)
        }));
    }
    if !rdev_hook_runs_on(Platform::current()) {
        return;
    }
    std::thread::spawn(move || {
        let _ = rdev::listen(move |event| handle_hook_event(&app, &event.event_type));
    });
}

#[tauri::command]
pub fn start_binding(state: State<AppState>) -> Result<(), String> {
    state
        .hotkey_manager
        .lock()
        .map_err(|e| e.to_string())?
        .start_binding();
    Ok(())
}

#[tauri::command]
pub fn start_save_binding(state: State<AppState>) -> Result<(), String> {
    state
        .hotkey_manager
        .lock()
        .map_err(|e| e.to_string())?
        .start_save_binding();
    Ok(())
}
