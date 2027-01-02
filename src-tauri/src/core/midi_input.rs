//! Reads notes from MIDI keyboards through ALSA's raw MIDI device files, so no
//! extra library is needed. Devices that appear later are picked up too.

/// A key on a MIDI keyboard going down, or with no velocity coming back up.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Note {
    pub pitch: u8,
    pub velocity: u8,
}

/// Stands for the sustain pedal: a velocity of 64 or more is down.
pub const PEDAL: u8 = 255;
const SUSTAIN_CONTROLLER: u8 = 64;

/// Turns one device's byte stream into notes.
#[derive(Default)]
pub struct Parser {
    status: u8,
    first: Option<u8>,
}

impl Parser {
    pub fn push(&mut self, byte: u8) -> Option<Note> {
        match byte {
            // Clock and active sensing may arrive in the middle of a message.
            0xF8..=0xFF => None,
            0x80..=0xF7 => {
                // System messages end running status; their data is skipped.
                self.status = if byte < 0xF0 { byte } else { 0 };
                self.first = None;
                None
            }
            data => {
                let kind = self.status & 0xF0;
                match kind {
                    0x80 | 0x90 | 0xA0 | 0xB0 | 0xE0 => {
                        let Some(first) = self.first.take() else {
                            self.first = Some(data);
                            return None;
                        };
                        match kind {
                            0x90 => Some(Note { pitch: first, velocity: data }),
                            0x80 => Some(Note { pitch: first, velocity: 0 }),
                            0xB0 if first == SUSTAIN_CONTROLLER => Some(Note { pitch: PEDAL, velocity: data }),
                            _ => None,
                        }
                    }
                    _ => None,
                }
            }
        }
    }
}

#[cfg(target_os = "linux")]
mod devices {
    use super::{Note, Parser};
    use std::collections::HashMap;
    use std::fs::{File, OpenOptions};
    use std::io::{ErrorKind, Read};
    use std::os::unix::fs::OpenOptionsExt;
    use std::path::PathBuf;
    use std::time::{Duration, Instant};

    const O_NONBLOCK: i32 = 0o4000;
    const RESCAN: Duration = Duration::from_secs(1);

    #[derive(Default)]
    pub struct MidiInputs {
        open: HashMap<PathBuf, (File, Parser)>,
        scanned: Option<Instant>,
        only: Option<String>,
        lost: bool,
    }

    /// The name ALSA gives the device behind `/dev/snd/midiC1D0`.
    fn device_name(path: &std::path::Path) -> String {
        let file = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        file.strip_prefix("midiC")
            .and_then(|rest| rest.split_once('D'))
            .and_then(|(card, device)| std::fs::read_to_string(format!("/proc/asound/card{card}/midi{device}")).ok())
            .and_then(|info| info.lines().next().map(|line| line.trim().to_string()))
            .filter(|name| !name.is_empty())
            .unwrap_or_else(|| file.to_string())
    }

    fn midi_paths() -> Vec<PathBuf> {
        let Ok(entries) = std::fs::read_dir("/dev/snd") else { return Vec::new() };
        entries
            .flatten()
            .map(|entry| entry.path())
            .filter(|path| path.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("midiC")))
            .collect()
    }

    pub fn input_names() -> Vec<String> {
        let mut names: Vec<String> = midi_paths().iter().map(|path| device_name(path)).collect();
        names.sort();
        names.dedup();
        names
    }

    impl MidiInputs {
        /// Listens to one device by name, or to all of them.
        pub fn choose(&mut self, only: Option<String>) {
            if self.only != only {
                self.only = only;
                self.open.clear();
                self.scanned = None;
            }
        }

        /// Whether a device has gone since the last call, with keys perhaps still down.
        pub fn take_lost(&mut self) -> bool {
            std::mem::take(&mut self.lost)
        }

        fn scan(&mut self) {
            for path in midi_paths() {
                if self.open.contains_key(&path) || self.only.as_ref().is_some_and(|name| *name != device_name(&path)) {
                    continue;
                }
                // Fails for output-only and busy devices; tried again on the next scan.
                if let Ok(file) = OpenOptions::new().read(true).custom_flags(O_NONBLOCK).open(&path) {
                    self.open.insert(path, (file, Parser::default()));
                }
            }
        }

        /// The notes that arrived since the last call, without waiting.
        pub fn poll(&mut self) -> Vec<Note> {
            if self.scanned.is_none_or(|at| at.elapsed() >= RESCAN) {
                self.scan();
                self.scanned = Some(Instant::now());
            }
            let mut notes = Vec::new();
            let mut buffer = [0u8; 256];
            let before = self.open.len();
            self.open.retain(|_, (file, parser)| match file.read(&mut buffer) {
                Ok(0) => false,
                Ok(read) => {
                    notes.extend(buffer[..read].iter().filter_map(|&byte| parser.push(byte)));
                    true
                }
                // Anything else means the device was unplugged.
                Err(e) => e.kind() == ErrorKind::WouldBlock,
            });
            self.lost |= self.open.len() < before;
            notes
        }
    }
}

#[cfg(windows)]
mod devices {
    use super::{Note, Parser};
    use midir::{Ignore, MidiInput, MidiInputConnection};
    use std::collections::HashMap;
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::time::{Duration, Instant};

    const RESCAN: Duration = Duration::from_secs(1);
    const CLIENT: &str = "HuMidi";

    pub struct MidiInputs {
        open: HashMap<String, MidiInputConnection<()>>,
        scanned: Option<Instant>,
        sender: Sender<Note>,
        notes: Receiver<Note>,
        only: Option<String>,
        lost: bool,
    }

    impl Default for MidiInputs {
        fn default() -> Self {
            let (sender, notes) = channel();
            MidiInputs { open: HashMap::new(), scanned: None, sender, notes, only: None, lost: false }
        }
    }

    pub fn input_names() -> Vec<String> {
        let Ok(probe) = MidiInput::new(CLIENT) else { return Vec::new() };
        probe.ports().iter().filter_map(|p| probe.port_name(p).ok()).collect()
    }

    impl MidiInputs {
        pub fn choose(&mut self, only: Option<String>) {
            if self.only != only {
                self.only = only;
                self.open.clear();
                self.scanned = None;
            }
        }

        pub fn take_lost(&mut self) -> bool {
            std::mem::take(&mut self.lost)
        }

        fn scan(&mut self) {
            let Ok(probe) = MidiInput::new(CLIENT) else { return };
            let names: Vec<String> = probe.ports().iter().filter_map(|p| probe.port_name(p).ok()).collect();
            let before = self.open.len();
            self.open.retain(|name, _| names.contains(name));
            self.lost |= self.open.len() < before;
            for name in names {
                if self.open.contains_key(&name) || self.only.as_ref().is_some_and(|only| *only != name) {
                    continue;
                }
                // Connecting consumes the client, so each keyboard gets its own.
                let Ok(mut input) = MidiInput::new(CLIENT) else { return };
                input.ignore(Ignore::All);
                let ports = input.ports();
                let Some(port) = ports.iter().find(|p| input.port_name(p).is_ok_and(|n| n == name)) else {
                    continue;
                };
                let sender = self.sender.clone();
                let mut parser = Parser::default();
                let connection = input.connect(
                    port,
                    "humidi-echo",
                    move |_, bytes, _| {
                        for note in bytes.iter().filter_map(|&byte| parser.push(byte)) {
                            let _ = sender.send(note);
                        }
                    },
                    (),
                );
                // A busy device is tried again on the next scan.
                if let Ok(connection) = connection {
                    self.open.insert(name, connection);
                }
            }
        }

        /// The notes that arrived since the last call, without waiting.
        pub fn poll(&mut self) -> Vec<Note> {
            if self.scanned.is_none_or(|at| at.elapsed() >= RESCAN) {
                self.scan();
                self.scanned = Some(Instant::now());
            }
            self.notes.try_iter().collect()
        }
    }
}

#[cfg(not(any(target_os = "linux", windows)))]
mod devices {
    #[derive(Default)]
    pub struct MidiInputs;

    pub fn input_names() -> Vec<String> {
        Vec::new()
    }

    impl MidiInputs {
        pub fn choose(&mut self, _only: Option<String>) {}

        pub fn take_lost(&mut self) -> bool {
            false
        }

        pub fn poll(&mut self) -> Vec<super::Note> {
            Vec::new()
        }
    }
}

pub use devices::{input_names, MidiInputs};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_sustain_pedal() {
        assert_eq!(parse(&[0xB0, 64, 127, 64, 0]), [Note { pitch: PEDAL, velocity: 127 }, Note { pitch: PEDAL, velocity: 0 }]);
    }

    fn parse(bytes: &[u8]) -> Vec<Note> {
        let mut parser = Parser::default();
        bytes.iter().filter_map(|&byte| parser.push(byte)).collect()
    }

    #[test]
    fn reads_notes_with_running_status_and_clock_bytes_in_between() {
        let on = Note { pitch: 60, velocity: 90 };
        let off = Note { pitch: 60, velocity: 0 };
        assert_eq!(parse(&[0x90, 60, 0xF8, 90, 60, 0]), [on, off]);
        assert_eq!(parse(&[0x81, 60, 40]), [off]);
    }

    #[test]
    fn skips_pedals_and_system_messages() {
        assert!(parse(&[0xB0, 7, 127, 0xC0, 5, 0xF0, 1, 2, 3, 0xF7, 60, 90]).is_empty());
    }
}
