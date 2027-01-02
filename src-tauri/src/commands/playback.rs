use crate::core::logfile;
use std::sync::mpsc;
use std::sync::Arc;
use std::time::Duration;
use std::time::Instant;
use crate::core::config::PlaybackConfig;
use crate::core::input_scan::scan_events;
use crate::core::live_echo::{self, Handle, Live, Message};
#[cfg(not(windows))]
use crate::managers::keyboard_hook::ACTIVE_DEVICES;
use crate::core::keyboard_driver::Key;
use crate::core::keyboard_driver::EnigoDriver;
use crate::core::keyboard_driver::KeyboardDriver;
use crate::core::keyboard_driver::Platform;
use crate::core::models::KeyEvent;
use crate::core::player::PlaybackEngine;
use crate::core::player::PlayerEvent;
use crate::core::uinput_driver::driver_or_explained_fallback;
use crate::core::uinput_driver::is_wayland_session;
use crate::core::uinput_driver::SharedSink;
use crate::managers::injected_echo::EchoTrackingDriver;
use crate::state::AppState;
use crate::state::PlaybackCommand;
use crate::state::PlaybackHandle;
use tauri::Emitter;
use tauri::Manager;
use tauri::State;
use super::*;

pub(crate) fn event_to_channel_payload(event: &PlayerEvent) -> (&'static str, serde_json::Value) {
    match event {
        PlayerEvent::Status(s) => ("status_updated", serde_json::json!(s)),
        PlayerEvent::Progress(p) => ("progress_updated", serde_json::json!(p)),
        PlayerEvent::Finished => ("playback_finished", serde_json::Value::Null),
        PlayerEvent::Visualizer(v) => ("visualizer_updated", serde_json::json!(v)),
        PlayerEvent::Pedal(b) => ("pedal_updated", serde_json::json!(b)),
        PlayerEvent::AutoPaused => ("auto_paused", serde_json::Value::Null),
        PlayerEvent::Error(e) => ("error_occurred", serde_json::json!(e)),
        PlayerEvent::Section(idx) => ("section_changed", serde_json::json!(idx)),
    }
}

pub fn run_playback_loop(
    mut engine: PlaybackEngine,
    driver: &mut dyn KeyboardDriver,
    cmd_rx: &mpsc::Receiver<PlaybackCommand>,
    mut emit: impl FnMut(&PlayerEvent),
    mut now_fn: impl FnMut() -> f64,
    mut sleep_fn: impl FnMut(f64),
) {
    // Commands that arrive during the countdown take effect once playback starts.
    let mut deferred = std::collections::VecDeque::new();
    if engine.should_run_countdown() {
        for msg in engine.countdown_messages() {
            emit(&PlayerEvent::Status(msg));
            // Short sleeps so that Stop does not have to wait out the countdown.
            for _ in 0..10 {
                sleep_fn(0.1);
                loop {
                    match cmd_rx.try_recv() {
                        Ok(PlaybackCommand::Stop | PlaybackCommand::Shutdown)
                        | Err(mpsc::TryRecvError::Disconnected) => {
                            emit(&PlayerEvent::Finished);
                            return;
                        }
                        Ok(command) => deferred.push_back(command),
                        Err(mpsc::TryRecvError::Empty) => break,
                    }
                }
            }
        }
    }

    if engine.should_release_pedal_on_start() {
        engine.release_pedal(driver);
    }
    engine.start(now_fn());
    let mut finished_emitted = false;

    loop {
        let outcome = engine.tick(driver, now_fn());
        for ev in &outcome.events {
            if matches!(ev, PlayerEvent::Finished) {
                finished_emitted = true;
            }
            match ev {
                PlayerEvent::Progress(_) => emit(&PlayerEvent::Progress(engine.current_time(now_fn()))),
                _ => emit(ev),
            }
        }
        if finished_emitted {
            break;
        }

        match deferred.pop_front().map_or_else(|| cmd_rx.try_recv(), Ok) {
            Ok(PlaybackCommand::TogglePause) => {
                for ev in engine.toggle_pause(now_fn()) {
                    emit(&ev);
                }
            }
            Ok(PlaybackCommand::Seek(target)) => engine.seek(target),
            Ok(PlaybackCommand::Velocity { curve, scale, min, max }) => {
                engine.set_velocity(curve, scale, min, max)
            }
            Ok(PlaybackCommand::Speed(speed)) => engine.set_speed(speed, now_fn()),
            Ok(PlaybackCommand::Stop) => {
                for ev in engine.stop() {
                    emit(&ev);
                }
                break;
            }
            Ok(PlaybackCommand::Shutdown) => break,
            Err(mpsc::TryRecvError::Empty) => {}
            // Nobody can stop this thread any more, so end it.
            Err(mpsc::TryRecvError::Disconnected) => break,
        }

        sleep_fn(outcome.suggested_sleep);
    }

    for ev in engine.shutdown(driver) {
        emit(&ev);
    }
    emit(&PlayerEvent::Visualizer(Vec::new()));
    emit(&PlayerEvent::Pedal(false));
    if !finished_emitted {
        emit(&PlayerEvent::Finished);
    }
}

#[cfg(target_os = "linux")]
pub(crate) const UINPUT_SETTLE: Duration = Duration::from_secs(1);

#[cfg(target_os = "linux")]
pub(crate) fn platform_uinput_sink(state: &AppState) -> Option<SharedSink> {
    crate::core::uinput_driver::shared_sink_or_open(
        &state.uinput_sink,
        crate::core::uinput_device::open,
        || std::thread::sleep(UINPUT_SETTLE),
    )
}

#[cfg(not(target_os = "linux"))]
pub(crate) fn platform_uinput_sink(_state: &AppState) -> Option<SharedSink> {
    None
}

/// Hands the keyboard thread a message, starting it when needed and ending it
/// when neither the echo nor live playing is on. `change` flips the one concerned.
fn tell_keyboard_thread<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    message: Message,
    change: impl Fn(&mut Handle),
) -> Result<(), String> {
    let state = app.state::<AppState>();
    let mut running = state.live_echo.lock().map_err(|e| e.to_string())?;
    if running.is_none() {
        if matches!(message, Message::Echo(None) | Message::Live(None)) {
            return Ok(());
        }
        let mut driver = EchoTrackingDriver::new(
            driver_or_explained_fallback(
                Platform::current(),
                is_wayland_session(|name| std::env::var(name).ok()),
                platform_uinput_sink(&state),
                EnigoDriver::new,
            )?,
            Arc::clone(&state.injected_echoes),
        );
        let (sender, messages) = mpsc::channel();
        let emitter = app.clone();
        std::thread::spawn(move || {
            live_echo::run(&mut driver, &messages, |note| {
                let _ = emitter.emit("live_midi_note", (note.pitch, note.velocity));
            })
        });
        *running = Some(Handle { sender, echo: false, live: false });
    }
    if let Some(handle) = running.as_mut() {
        handle.sender.send(message).map_err(|e| e.to_string())?;
        change(handle);
        // Dropping the sender ends the thread, which releases what it holds.
        if !handle.echo && !handle.live {
            *running = None;
        }
    }
    Ok(())
}

/// A MIDI keyboard can be echoed without being able to read the computer's.
#[cfg(not(windows))]
fn playing_midi<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<bool, String> {
    let state = app.state::<AppState>();
    let running = state.live_echo.lock().map_err(|e| e.to_string())?;
    Ok(running.as_ref().is_some_and(|handle| handle.live))
}

/// Starts, reconfigures or (with no settings) stops echoing the player's typing.
#[tauri::command]
pub async fn set_live_echo<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: Option<PlaybackConfig>,
) -> Result<(), String> {
    run_blocking(move || {
        if config.is_some() {
            // Keys are only safe to echo when what HuMidi types can be left out:
            // read from the devices on Linux, not marked as injected on Windows.
            #[cfg(not(windows))]
            if ACTIVE_DEVICES.count() == 0 && !playing_midi(&app)? {
                return Err("Echoing your typing needs read access to the keyboard: add your user to the input group.".to_string());
            }
        }
        let on = config.is_some();
        #[cfg(windows)]
        if on {
            let app = app.clone();
            crate::core::win_desktop::watch_typing(move |key, pressed| {
                if let Ok(running) = app.state::<AppState>().live_echo.lock() {
                    if let Some(handle) = running.as_ref() {
                        let _ = handle.sender.send(Message::Key(key, pressed));
                    }
                }
            });
        }
        tell_keyboard_thread(&app, Message::Echo(config.map(Box::new)), |handle| handle.echo = on)
    })
    .await
}

/// Starts, reconfigures or (with no settings) stops listening to a MIDI keyboard.
#[tauri::command]
pub async fn set_live_midi<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: Option<PlaybackConfig>,
    device: Option<String>,
    send: bool,
) -> Result<(), String> {
    run_blocking(move || {
        let live = config.map(|config| Box::new(Live { device, send, config }));
        let on = live.is_some();
        tell_keyboard_thread(&app, Message::Live(live), |handle| handle.live = on)
    })
    .await
}

#[tauri::command]
pub async fn list_midi_inputs() -> Result<Vec<String>, String> {
    run_blocking(|| Ok(crate::core::midi_input::input_names())).await
}

/// Releases every key HuMidi can press, whatever the engine thinks is held.
pub fn release_all_keys(driver: &mut dyn KeyboardDriver) {
    let characters = "1234567890qwertyuiopasdfghjklzxcvbnm".chars().map(Key::Char);
    let others = [Key::Space, Key::Shift, Key::Ctrl, Key::Alt];
    let keypad = (0..=12).map(Key::Keypad);
    for key in characters.chain(others).chain(keypad) {
        let _ = driver.release(key);
    }
}

pub fn engine_starting_at(
    config: PlaybackConfig,
    events: Vec<KeyEvent>,
    total_duration: f64,
    start_time: f64,
) -> PlaybackEngine {
    let mut engine = PlaybackEngine::new(config, Vec::new());
    engine.load_compiled_events(events, total_duration);
    if start_time > 0.0 {
        engine.seek(start_time);
    }
    engine
}

pub(crate) fn start_playback_blocking<R: tauri::Runtime>(
    state: &AppState,
    app: &tauri::AppHandle<R>,
    config: PlaybackConfig,
    start_time: f64,
) -> Result<(), String> {
    let (merged_events, total_dur) = {
        let session = state.playback_session.lock().map_err(|e| e.to_string())?;
        let merged_events = session
            .merged_events
            .clone()
            .ok_or("Pedal must be compiled before playback can start.")?;
        scan_events(&merged_events)?;
        session
            .tempo_map
            .as_ref()
            .ok_or("Notes must be compiled before playback can start.")?;
        let total_dur = merged_events
            .last()
            .map(|e| e.time)
            .unwrap_or(session.total_dur);
        (merged_events, total_dur)
    };

    // A thread left running would keep typing with no way to stop it.
    shutdown_playback_now(state);

    let mut driver = EchoTrackingDriver::new(
        driver_or_explained_fallback(
            Platform::current(),
            is_wayland_session(|name| std::env::var(name).ok()),
            platform_uinput_sink(state),
            EnigoDriver::new,
        )?,
        Arc::clone(&state.injected_echoes),
    );
    logfile::set_verbose(config.debug_mode);
    logfile::debug(|| {
        format!(
            "Playback from {start_time:.1}s of {total_dur:.1}s: {} events, tempo {}, midi_connect {}, velocity_keys {}, auto_focus {}",
            merged_events.len(),
            config.tempo,
            config.midi_connect,
            config.velocity_keys,
            config.auto_focus_sober,
        )
    });
    // Before any key is sent. A failure only means the user switches by hand.
    if config.auto_focus_sober {
        if let Err(e) = crate::core::sober_focus::focus_sober() {
            let _ = app.emit("status_updated", format!("Could not focus Sober: {e}"));
        }
    }
    let engine = engine_starting_at(config, merged_events, total_dur, start_time);

    let (cmd_tx, cmd_rx) = mpsc::channel();
    let app_for_thread = app.clone();
    let app_for_cleanup = app.clone();

    let thread = std::thread::spawn(move || {
        let start_instant = Instant::now();
        run_playback_loop(
            engine,
            &mut driver,
            &cmd_rx,
            |ev| {
                let (channel, payload) = event_to_channel_payload(ev);
                let _ = app_for_thread.emit(channel, payload);
            },
            || start_instant.elapsed().as_secs_f64(),
            |secs| {
                if secs > 0.0 {
                    std::thread::sleep(Duration::from_secs_f64(secs));
                }
            },
        );
        release_all_keys(&mut driver);
    });

    *state.playback_handle.lock().map_err(|e| e.to_string())? = Some(PlaybackHandle {
        cmd_tx,
        thread,
    });

    let _ = app_for_cleanup.emit("playback_started", ());
    Ok(())
}

#[tauri::command]
pub async fn start_playback<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    config: PlaybackConfig,
    start_time: f64,
) -> Result<(), String> {
    run_blocking(move || start_playback_blocking(&app.state::<AppState>(), &app, config, start_time)).await
}

#[tauri::command]
pub fn toggle_pause(state: State<AppState>) -> Result<(), String> {
    logfile::debug(|| "Pause toggled".into());
    let guard = state.playback_handle.lock().map_err(|e| e.to_string())?;
    if let Some(handle) = guard.as_ref() {
        let _ = handle.cmd_tx.send(PlaybackCommand::TogglePause);
    }
    Ok(())
}

/// Applies new velocity settings to the song that is already loaded in the playback thread.
#[tauri::command]
pub fn set_velocity(state: State<AppState>, curve: f64, scale: f64, min: i32, max: i32) -> Result<(), String> {
    let guard = state.playback_handle.lock().map_err(|e| e.to_string())?;
    if let Some(handle) = guard.as_ref() {
        let _ = handle.cmd_tx.send(PlaybackCommand::Velocity { curve, scale, min, max });
    }
    Ok(())
}

#[tauri::command]
pub fn set_speed(state: State<AppState>, speed: f64) -> Result<(), String> {
    logfile::debug(|| format!("Live speed {speed}"));
    let guard = state.playback_handle.lock().map_err(|e| e.to_string())?;
    if let Some(handle) = guard.as_ref() {
        let _ = handle.cmd_tx.send(PlaybackCommand::Speed(speed));
    }
    Ok(())
}

#[tauri::command]
pub fn stop_playback(state: State<AppState>) -> Result<(), String> {
    logfile::debug(|| "Stop requested".into());
    let guard = state.playback_handle.lock().map_err(|e| e.to_string())?;
    if let Some(handle) = guard.as_ref() {
        let _ = handle.cmd_tx.send(PlaybackCommand::Stop);
    }
    Ok(())
}

#[tauri::command]
pub fn seek_playback(state: State<AppState>, target_time: f64) -> Result<(), String> {
    logfile::debug(|| format!("Seek to {target_time:.1}s"));
    let guard = state.playback_handle.lock().map_err(|e| e.to_string())?;
    if let Some(handle) = guard.as_ref() {
        let _ = handle.cmd_tx.send(PlaybackCommand::Seek(target_time));
    }
    Ok(())
}

pub fn shutdown_playback_now(state: &AppState) {
    let handle = state.playback_handle.lock().ok().and_then(|mut g| g.take());
    if let Some(handle) = handle {
        let _ = handle.cmd_tx.send(PlaybackCommand::Shutdown);
        let _ = handle.thread.join();
    }
}
