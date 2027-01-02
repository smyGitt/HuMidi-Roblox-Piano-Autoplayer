//! A plain text log on disk, so a problem can still be read after the app is closed.
//!
//! Nothing here can fail loudly: a log that cannot be written is simply skipped.

use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

pub const FILE_NAME: &str = "humidi.log";
/// Past this size the file becomes `humidi.log.1` and a new one is started.
const MAX_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Clone, Copy)]
pub enum Level {
    Info,
    Warn,
    Error,
    Debug,
}

impl Level {
    pub fn parse(name: &str) -> Self {
        match name {
            "WARN" => Level::Warn,
            "ERROR" => Level::Error,
            "DEBUG" => Level::Debug,
            _ => Level::Info,
        }
    }

    fn label(self) -> &'static str {
        match self {
            Level::Info => "INFO ",
            Level::Warn => "WARN ",
            Level::Error => "ERROR",
            Level::Debug => "DEBUG",
        }
    }
}

struct LogFile {
    path: PathBuf,
    file: File,
    size: u64,
}

impl LogFile {
    fn open(dir: &Path) -> std::io::Result<Self> {
        fs::create_dir_all(dir)?;
        let path = dir.join(FILE_NAME);
        let file = OpenOptions::new().create(true).append(true).open(&path)?;
        let size = file.metadata()?.len();
        Ok(Self { path, file, size })
    }

    fn write(&mut self, line: &str, max_bytes: u64) -> std::io::Result<()> {
        if self.size > 0 && self.size + line.len() as u64 > max_bytes {
            fs::rename(&self.path, self.path.with_extension("log.1"))?;
            self.file = OpenOptions::new().create(true).append(true).open(&self.path)?;
            self.size = 0;
        }
        self.file.write_all(line.as_bytes())?;
        self.size += line.len() as u64;
        Ok(())
    }
}

static LOG: Mutex<Option<LogFile>> = Mutex::new(None);
/// Follows the "Debug Output" option.
static VERBOSE: AtomicBool = AtomicBool::new(false);

pub fn init(dir: &Path) {
    if let Ok(mut log) = LOG.lock() {
        *log = LogFile::open(dir).ok();
    }
}

pub fn set_verbose(on: bool) {
    VERBOSE.store(on, Ordering::Relaxed);
}

/// One line per entry, so a message cannot pose as another entry.
fn format_line(time: &str, level: Level, message: &str) -> String {
    format!("{time} {} {}\n", level.label(), message.trim().replace('\n', " | "))
}

pub fn write(level: Level, message: &str) {
    let time = chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f").to_string();
    let line = format_line(&time, level, message);
    if let Ok(mut log) = LOG.lock() {
        if let Some(log) = log.as_mut() {
            let _ = log.write(&line, MAX_BYTES);
        }
    }
}

/// Only written while "Debug Output" is on.
pub fn debug(message: impl FnOnce() -> String) {
    if VERBOSE.load(Ordering::Relaxed) {
        write(Level::Debug, &message());
    }
}

/// A crash is the one thing the on-screen log can never show.
pub fn record_panics() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        write(Level::Error, &format!("Crash: {info}"));
        default_hook(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_one_old_file_when_full() {
        let dir = std::env::temp_dir().join(format!("humidi-log-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        let mut log = LogFile::open(&dir).unwrap();
        for line in ["first line\n", "second line\n", "third line\n"] {
            log.write(line, 15).unwrap();
        }
        assert_eq!(fs::read_to_string(dir.join(FILE_NAME)).unwrap(), "third line\n");
        assert_eq!(fs::read_to_string(dir.join("humidi.log.1")).unwrap(), "second line\n");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_message_stays_on_one_line() {
        assert_eq!(format_line("T", Level::Warn, "a\nb\n"), "T WARN  a | b\n");
    }
}
