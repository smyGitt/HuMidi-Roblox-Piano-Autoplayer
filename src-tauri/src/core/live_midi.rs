//! Plays a MIDI keyboard into the game as it is played: through MIDI Connect, or
//! as the piano's own keys with the velocity set by Alt.

use std::collections::HashMap;
use std::time::Duration;

use crate::core::config::PlaybackConfig;
use crate::core::keyboard_driver::{self as kb, Key, KeyboardDriver};
use crate::core::midi::{KeyMapper, Modifier};
use crate::core::midi_input::{Note, PEDAL};
use crate::core::player::{self, shaped_velocity, velocity_level, VELOCITY_KEYS};

#[derive(Default)]
pub struct LiveOutput {
    /// Which pitch holds each key; two pitches can share one key.
    keys: HashMap<char, u8>,
    /// Held MIDI Connect notes.
    notes: Vec<u8>,
    pedal: Option<bool>,
    level: Option<usize>,
    mapper: Option<KeyMapper>,
}

impl LiveOutput {
    pub fn play(&mut self, driver: &mut dyn KeyboardDriver, note: Note, config: &PlaybackConfig) {
        if note.pitch == PEDAL {
            self.pedal(driver, note.velocity >= 64, config.midi_connect);
        } else if config.midi_connect {
            if note.velocity > 0 {
                player::send_midi_note(driver, note.pitch, i32::from(note.velocity), config);
                if !self.notes.contains(&note.pitch) {
                    self.notes.push(note.pitch);
                }
            } else if let Some(i) = self.notes.iter().position(|&p| p == note.pitch) {
                self.notes.remove(i);
                player::send_midi_note_off(driver, note.pitch);
            }
        } else {
            self.key(driver, note, config);
        }
    }

    fn pedal(&mut self, driver: &mut dyn KeyboardDriver, down: bool, midi_connect: bool) {
        // A pedal sends a stream of positions; only the changes matter.
        if self.pedal == down.then_some(midi_connect) {
            return;
        }
        if down {
            self.pedal = Some(midi_connect);
            if midi_connect {
                player::send_pedal(driver, true);
            } else {
                let _ = driver.press(Key::Space);
            }
        } else {
            self.release_pedal(driver);
        }
    }

    fn release_pedal(&mut self, driver: &mut dyn KeyboardDriver) {
        match self.pedal.take() {
            Some(true) => player::send_pedal(driver, false),
            Some(false) => {
                let _ = driver.release(Key::Space);
            }
            None => {}
        }
    }

    fn key(&mut self, driver: &mut dyn KeyboardDriver, note: Note, config: &PlaybackConfig) {
        // Built once per layout, not for every note.
        if self.mapper.as_ref().is_none_or(|m| m.use_88_key_layout != config.use_88_key_layout) {
            self.mapper = Some(KeyMapper::new(config.use_88_key_layout));
        }
        let Some(data) = self.mapper.as_ref().and_then(|m| m.get_key_data(i32::from(note.pitch))).cloned() else { return };
        let key = data.key;
        if note.velocity == 0 {
            if self.keys.get(&key) == Some(&note.pitch) {
                self.keys.remove(&key);
                let _ = driver.release(Key::Char(key));
            }
            return;
        }
        if self.keys.remove(&key).is_some() {
            let _ = driver.release(Key::Char(key));
            std::thread::sleep(Duration::from_millis(1));
        }
        if config.velocity_keys {
            self.set_level(driver, velocity_level(shaped_velocity(i32::from(note.velocity), config)));
        }
        let modifiers: Vec<Key> = data
            .modifiers
            .iter()
            .map(|m| match m {
                Modifier::Ctrl => Key::Ctrl,
                Modifier::Shift => Key::Shift,
            })
            .collect();
        let mut guard = kb::pressed(driver, &modifiers);
        if guard.press(Key::Char(key)).is_ok() {
            self.keys.insert(key, note.pitch);
        }
    }

    fn set_level(&mut self, driver: &mut dyn KeyboardDriver, level: usize) {
        let key = VELOCITY_KEYS[level] as char;
        // Tapping a key that is holding a note would cut it, so keep the old level.
        if self.level == Some(level) || self.keys.contains_key(&key) {
            return;
        }
        {
            let mut alt = kb::pressed(driver, &[Key::Alt]);
            if alt.press(Key::Char(key)).is_err() || alt.release(Key::Char(key)).is_err() {
                return;
            }
        }
        self.level = Some(level);
        std::thread::sleep(Duration::from_millis(1));
    }

    pub fn holds_keys(&self) -> bool {
        !self.keys.is_empty()
    }

    /// Lets go of everything still held.
    pub fn silence(&mut self, driver: &mut dyn KeyboardDriver) {
        for (key, _) in self.keys.drain() {
            let _ = driver.release(Key::Char(key));
        }
        for pitch in self.notes.drain(..) {
            player::send_midi_note_off(driver, pitch);
        }
        self.release_pedal(driver);
        self.level = None;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::keyboard_driver::KeyActionResult;

    #[derive(Default)]
    struct Recording(Vec<(bool, Key)>);

    impl KeyboardDriver for Recording {
        fn press(&mut self, key: Key) -> KeyActionResult {
            self.0.push((true, key));
            Ok(())
        }
        fn release(&mut self, key: Key) -> KeyActionResult {
            self.0.push((false, key));
            Ok(())
        }
    }

    fn note(pitch: u8, velocity: u8) -> Note {
        Note { pitch, velocity }
    }

    #[test]
    fn a_black_key_holds_shift_only_while_it_is_struck() {
        let (mut out, mut driver) = (LiveOutput::default(), Recording::default());
        let config = PlaybackConfig::default();
        out.play(&mut driver, note(37, 90), &config);
        out.play(&mut driver, note(37, 0), &config);
        assert_eq!(
            driver.0,
            [(true, Key::Shift), (true, Key::Char('1')), (false, Key::Shift), (false, Key::Char('1'))]
        );
    }

    #[test]
    fn a_shared_key_is_released_only_by_the_note_that_holds_it() {
        let (mut out, mut driver) = (LiveOutput::default(), Recording::default());
        let config = PlaybackConfig::default();
        out.play(&mut driver, note(36, 90), &config);
        out.play(&mut driver, note(37, 90), &config);
        driver.0.clear();
        out.play(&mut driver, note(36, 0), &config);
        assert!(driver.0.is_empty());
        out.silence(&mut driver);
        assert_eq!(driver.0, [(false, Key::Char('1'))]);
    }

    #[test]
    fn velocity_keys_tap_alt_once_per_change_of_level() {
        let (mut out, mut driver) = (LiveOutput::default(), Recording::default());
        let config = PlaybackConfig { velocity_keys: true, ..PlaybackConfig::default() };
        out.play(&mut driver, note(60, 100), &config);
        out.play(&mut driver, note(62, 100), &config);
        assert_eq!(driver.0.iter().filter(|&&a| a == (true, Key::Alt)).count(), 1);
    }

    #[test]
    fn the_pedal_presses_space_on_changes_only() {
        let (mut out, mut driver) = (LiveOutput::default(), Recording::default());
        let config = PlaybackConfig::default();
        for value in [100, 127, 0, 0] {
            out.play(&mut driver, note(PEDAL, value), &config);
        }
        assert_eq!(driver.0, [(true, Key::Space), (false, Key::Space)]);
    }
}
