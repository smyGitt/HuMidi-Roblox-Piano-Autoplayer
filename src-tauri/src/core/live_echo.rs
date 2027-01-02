//! Echoes what the player plays, a note value later, the way it came in: typing
//! on a physical keyboard is typed again with the same Shift/Ctrl, and a MIDI
//! keyboard is repeated through MIDI Connect. HuMidi's own virtual keyboard is
//! never read, so an echo cannot echo itself.

use std::collections::{HashMap, HashSet};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};

use crate::core::config::PlaybackConfig;
use crate::core::keyboard_driver::{Key, KeyboardDriver};
use crate::core::live_midi::LiveOutput;
use crate::core::midi_input::{MidiInputs, Note, PEDAL};
use crate::core::player;
use crate::managers::hotkey_manager::{normalize, Modifier, RawKey};

const PIANO_KEYS: &str = "1234567890qwertyuiopasdfghjklzxcvbnm";
/// How often MIDI keyboards are read; the most an echo can be late by.
const MIDI_POLL: Duration = Duration::from_millis(2);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stroke {
    pub key: char,
    pub shift: bool,
    pub ctrl: bool,
}

/// What is echoed, which also says how.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Sound {
    Typed(Stroke),
    Midi(Note),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Action {
    pub sound: Sound,
    pub press: bool,
}

#[derive(Default)]
pub struct Scheduler {
    shift: bool,
    ctrl: bool,
    other_modifier: bool,
    /// "/" opens the game's chat; typing there must not be echoed.
    chatting: bool,
    /// Keys the player holds whose press is being echoed.
    held: HashMap<char, Stroke>,
    held_midi: HashSet<u8>,
    pending: Vec<(Instant, Action)>,
}

impl Scheduler {
    pub fn gap(config: &PlaybackConfig) -> Duration {
        let beats = config.live_delay_beats.clamp(0.0625, 8.0);
        let bpm = config.live_delay_bpm.clamp(20.0, 400.0);
        Duration::from_secs_f64(beats * 60.0 / bpm)
    }

    pub fn key(&mut self, raw: RawKey, pressed: bool, now: Instant, config: &PlaybackConfig) {
        match normalize(raw) {
            RawKey::Mod(Modifier::Shift) => self.shift = pressed,
            RawKey::Mod(Modifier::Ctrl) => self.ctrl = pressed,
            RawKey::Mod(_) => self.other_modifier = pressed,
            RawKey::Char('/') if pressed => self.chatting = true,
            RawKey::Named("Enter" | "Escape") if pressed => self.chatting = false,
            RawKey::Char(key) if PIANO_KEYS.contains(key) => {
                if pressed {
                    // Ctrl is part of a note only on the 88-key layout.
                    let shortcut = self.other_modifier || (self.ctrl && !config.use_88_key_layout);
                    if self.chatting || shortcut || self.held.contains_key(&key) {
                        return;
                    }
                    let stroke = Stroke { key, shift: self.shift, ctrl: self.ctrl };
                    self.held.insert(key, stroke);
                    self.schedule(Sound::Typed(stroke), true, now, config);
                } else if let Some(stroke) = self.held.remove(&key) {
                    self.schedule(Sound::Typed(stroke), false, now, config);
                }
            }
            _ => {}
        }
    }

    pub fn midi(&mut self, note: Note, now: Instant, config: &PlaybackConfig) {
        if note.pitch == PEDAL {
            return;
        }
        if note.velocity > 0 {
            // MIDI Connect types on the number pad, which would end up in an open chat.
            if !self.chatting && self.held_midi.insert(note.pitch) {
                self.schedule(Sound::Midi(note), true, now, config);
            }
        } else if self.held_midi.remove(&note.pitch) {
            self.schedule(Sound::Midi(note), false, now, config);
        }
    }

    fn schedule(&mut self, sound: Sound, press: bool, now: Instant, config: &PlaybackConfig) {
        let gap = Self::gap(config);
        for repeat in 1..=config.live_delay_repeats.clamp(1, 4) {
            self.pending.push((now + gap * repeat as u32, Action { sound, press }));
        }
    }

    pub fn next_due(&self) -> Option<Instant> {
        self.pending.iter().map(|&(at, _)| at).min()
    }

    pub fn take_due(&mut self, now: Instant) -> Vec<Action> {
        let mut due: Vec<(Instant, Action)> = Vec::new();
        self.pending.retain(|&(at, action)| {
            if at <= now {
                due.push((at, action));
            }
            at > now
        });
        due.sort_by_key(|&(at, _)| at);
        due.into_iter().map(|(_, action)| action).collect()
    }
}

/// Plays the echoes, counting overlaps so a note is let go only by its last one.
#[derive(Default)]
pub struct Output {
    down: HashMap<char, u32>,
    midi_down: HashMap<u8, u32>,
    /// Echoes of a MIDI keyboard when it plays as piano keys.
    keys: LiveOutput,
}

impl Output {
    pub fn play(&mut self, driver: &mut dyn KeyboardDriver, action: Action, config: &PlaybackConfig) {
        match action.sound {
            Sound::Typed(stroke) => self.play_typed(driver, stroke, action.press),
            Sound::Midi(note) => self.play_midi(driver, note, action.press, config),
        }
    }

    fn play_typed(&mut self, driver: &mut dyn KeyboardDriver, stroke: Stroke, press: bool) {
        let count = self.down.entry(stroke.key).or_insert(0);
        if !press {
            if *count > 0 {
                *count -= 1;
                if *count == 0 {
                    let _ = driver.release(Key::Char(stroke.key));
                }
            }
            return;
        }
        if *count > 0 {
            let _ = driver.release(Key::Char(stroke.key));
            std::thread::sleep(Duration::from_millis(1));
        }
        *count += 1;
        let mut modifiers = Vec::new();
        if stroke.shift {
            modifiers.push(Key::Shift);
        }
        if stroke.ctrl {
            modifiers.push(Key::Ctrl);
        }
        for &m in &modifiers {
            let _ = driver.press(m);
        }
        let _ = driver.press(Key::Char(stroke.key));
        for &m in &modifiers {
            let _ = driver.release(m);
        }
    }

    fn play_midi(&mut self, driver: &mut dyn KeyboardDriver, note: Note, press: bool, config: &PlaybackConfig) {
        let count = self.midi_down.entry(note.pitch).or_insert(0);
        if press {
            *count += 1;
        } else {
            // Only the last of the overlapping repeats lets go.
            if *count == 0 {
                return;
            }
            *count -= 1;
            if *count > 0 {
                return;
            }
        }
        let sent = Note { velocity: if press { note.velocity } else { 0 }, ..note };
        if !config.midi_connect {
            self.keys.play(driver, sent, config);
        } else if press {
            player::send_midi_note(driver, note.pitch, i32::from(note.velocity), config);
        } else {
            player::send_midi_note_off(driver, note.pitch);
        }
    }

    /// Lets go of everything still held.
    pub fn silence(&mut self, driver: &mut dyn KeyboardDriver) {
        for (key, count) in self.down.drain() {
            if count > 0 {
                let _ = driver.release(Key::Char(key));
            }
        }
        for (pitch, count) in self.midi_down.drain() {
            // As piano keys they are held by `keys`, not by pitch.
            if count > 0 && !self.keys.holds_keys() {
                player::send_midi_note_off(driver, pitch);
            }
        }
        self.keys.silence(driver);
    }
}

/// Playing a MIDI keyboard: which one, and whether the game hears it.
#[derive(Clone)]
pub struct Live {
    pub device: Option<String>,
    pub send: bool,
    pub config: PlaybackConfig,
}

pub enum Message {
    Key(RawKey, bool),
    /// Echo settings, or none to stop echoing.
    Echo(Option<Box<PlaybackConfig>>),
    Live(Option<Box<Live>>),
}

/// The running thread and what it is being used for.
pub struct Handle {
    pub sender: Sender<Message>,
    pub echo: bool,
    pub live: bool,
}

/// Runs until the sender is dropped. `heard` is told every note while playing live.
pub fn run(driver: &mut dyn KeyboardDriver, messages: &Receiver<Message>, heard: impl Fn(Note)) {
    let mut scheduler = Scheduler::default();
    let mut output = Output::default();
    let mut midi = MidiInputs::default();
    let mut echo: Option<PlaybackConfig> = None;
    let mut live: Option<Live> = None;
    let mut played = LiveOutput::default();
    loop {
        let wait = scheduler
            .next_due()
            .map_or(MIDI_POLL, |at| at.saturating_duration_since(Instant::now()).min(MIDI_POLL));
        match messages.recv_timeout(wait) {
            Ok(Message::Key(raw, pressed)) => {
                if let Some(config) = &echo {
                    scheduler.key(raw, pressed, Instant::now(), config);
                }
            }
            Ok(Message::Echo(next)) => {
                // Held echoes are released the way they were sent.
                output.silence(driver);
                scheduler = Scheduler::default();
                echo = next.map(|config| *config);
            }
            Ok(Message::Live(next)) => {
                played.silence(driver);
                live = next.map(|live| *live);
                midi.choose(live.as_ref().and_then(|live| live.device.clone()));
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => break,
        }
        if echo.is_some() || live.is_some() {
            for note in midi.poll() {
                if let Some(live) = &live {
                    if live.send {
                        played.play(driver, note, &live.config);
                    }
                    heard(note);
                }
                if let Some(config) = &echo {
                    scheduler.midi(note, Instant::now(), config);
                }
            }
        }
        if midi.take_lost() {
            played.silence(driver);
        }
        if let Some(config) = &echo {
            for action in scheduler.take_due(Instant::now()) {
                output.play(driver, action, config);
            }
        }
    }
    output.silence(driver);
    played.silence(driver);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> PlaybackConfig {
        PlaybackConfig { live_delay_beats: 1.0, live_delay_repeats: 2, live_delay_bpm: 120.0, ..Default::default() }
    }

    #[test]
    fn repeats_the_stroke_with_its_shift_after_each_gap() {
        let (config, start) = (config(), Instant::now());
        let mut scheduler = Scheduler::default();
        scheduler.key(RawKey::ModLeft(Modifier::Shift), true, start, &config);
        scheduler.key(RawKey::Char('t'), true, start, &config);
        scheduler.key(RawKey::ModLeft(Modifier::Shift), false, start, &config);
        scheduler.key(RawKey::Char('t'), false, start + Duration::from_millis(100), &config);
        assert!(scheduler.take_due(start + Duration::from_millis(499)).is_empty());
        let stroke = Stroke { key: 't', shift: true, ctrl: false };
        let first = scheduler.take_due(start + Duration::from_millis(600));
        assert_eq!(first, [Action { sound: Sound::Typed(stroke), press: true }, Action { sound: Sound::Typed(stroke), press: false }]);
        assert_eq!(scheduler.take_due(start + Duration::from_secs(2)).len(), 2);
    }

    #[test]
    fn echoes_a_midi_note_as_midi_with_its_velocity() {
        let (config, start) = (config(), Instant::now());
        let mut scheduler = Scheduler::default();
        let note = Note { pitch: 60, velocity: 40 };
        scheduler.midi(note, start, &config);
        let due = scheduler.take_due(start + Duration::from_millis(500));
        assert_eq!(due, [Action { sound: Sound::Midi(note), press: true }]);
    }

    #[test]
    fn stays_quiet_in_chat_and_for_shortcuts() {
        let (config, now) = (config(), Instant::now());
        let mut scheduler = Scheduler::default();
        scheduler.key(RawKey::Char('/'), true, now, &config);
        scheduler.key(RawKey::Char('h'), true, now, &config);
        assert!(scheduler.next_due().is_none());
        scheduler.key(RawKey::Named("Enter"), true, now, &config);
        scheduler.key(RawKey::Mod(Modifier::Alt), true, now, &config);
        scheduler.key(RawKey::Char('t'), true, now, &config);
        assert!(scheduler.next_due().is_none());
    }
}
