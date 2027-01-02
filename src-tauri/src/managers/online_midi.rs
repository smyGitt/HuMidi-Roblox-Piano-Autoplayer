use crate::managers::library::SongOrigin;
use std::path::{Path, PathBuf};

pub const START_URL: &str = "https://musescore.com/sheetmusic";
pub const SCORE_TITLE_PREFIX: &str = "humidi-score:";
pub const SEARCH_WINDOW_LABEL: &str = "online-midi";
pub const SEARCH_WINDOW_TITLE: &str = "Find MIDI online - HuMidi";
pub const USERSCRIPT_RESOURCE: &str = "third_party/dl-librescore/dl-librescore.user.js";
pub const USERSCRIPT_SHA256: &str = "ff5f497a66515a201f822c309daf76a6daa78c702bc7300ef1dc569c14e8be6a";
pub const MISSING_SCRIPT_MESSAGE: &str = "The bundled MIDI download script is missing.";
pub const MODIFIED_SCRIPT_MESSAGE: &str =
    "The bundled MIDI download script does not match its recorded checksum, so it was not run. Reinstall HuMidi.";
pub const USERSCRIPT_HOMEPAGE: &str = "https://github.com/LibreScore/dl-librescore";
pub const USERSCRIPT_VERSION_FALLBACK: &str = "bundled";
pub const MAX_AUTHOR_CHARS: usize = 200;
pub const MAX_FILE_NAME_CHARS: usize = 120;
pub const MIDI_ADDED_EVENT: &str = "online-midi-added";
pub const MIDI_FAILED_EVENT: &str = "online-midi-failed";
pub const WINDOW_WIDTH: f64 = 1100.0;
pub const WINDOW_HEIGHT: f64 = 800.0;

pub fn load_userscript(path: &Path, expected_sha256: &str) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|_| MISSING_SCRIPT_MESSAGE.to_string())?;
    if !crate::managers::library::hash_bytes(&bytes).eq_ignore_ascii_case(expected_sha256) {
        return Err(MODIFIED_SCRIPT_MESSAGE.to_string());
    }
    String::from_utf8(bytes).map_err(|_| MODIFIED_SCRIPT_MESSAGE.to_string())
}

const BRIDGE_SCRIPT: &str = include_str!("online_midi/bridge.js");
const SHIM_SCRIPT: &str = include_str!("online_midi/shim.js");
const MUSESCORE_HOST: &str = "musescore.com";
const MUSESCORE_SUBDOMAIN_SUFFIX: &str = ".musescore.com";
const HTTPS_PREFIX: &str = "https://";
const SCORES_SEGMENT: &str = "scores";
const MIDI_EXTENSIONS: [&str; 2] = ["mid", "midi"];
const REPLACEMENT_CHAR: char = '_';
const FORBIDDEN_FILE_CHARS: [char; 7] = ['<', '>', ':', '"', '|', '?', '*'];
const RESERVED_DEVICE_NAMES: [&str; 4] = ["CON", "PRN", "AUX", "NUL"];
const NUMBERED_DEVICE_PREFIXES: [&str; 2] = ["COM", "LPT"];
const FIRST_DUPLICATE_NUMBER: u32 = 2;
const SCORE_PATH_PATTERN: &str = "/scores/\\d+/?$";
const MIDI_BUTTON_LABEL: &str = "MIDI";
const BUTTON_ID: &str = "humidi-download";
const TITLE_RESTORE_MS: u64 = 50;
const BUTTON_POLL_MS: u64 = 250;
const BUTTON_MAX_WAIT_MS: u64 = 20000;
const DEFAULT_HTTP_METHOD: &str = "GET";
const BUTTON_CSS: &str = "position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:12px 16px;border:0;border-radius:10px;background:#7c5cff;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4)";
const LABEL_IDLE: &str = "Download MIDI to HuMidi";
const LABEL_BUSY: &str = "Preparing MIDI...";
const LABEL_DONE: &str = "Saved to your HuMidi library";
const LABEL_FAILED: &str = "Could not download this MIDI";
const LABEL_MISSING: &str = "No MIDI download found on this page";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScoreMeta {
    pub url: String,
    pub author: Option<String>,
}

fn https_host_and_rest(url: &str) -> Option<(&str, &str)> {
    let rest = url.strip_prefix(HTTPS_PREFIX)?;
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    Some((&rest[..end], &rest[end..]))
}

fn is_musescore_host(host: &str) -> bool {
    host == MUSESCORE_HOST
        || host
            .strip_suffix(MUSESCORE_SUBDOMAIN_SUFFIX)
            .is_some_and(|sub| !sub.is_empty() && sub.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.'))
}

pub fn is_allowed_navigation(url: &str) -> bool {
    https_host_and_rest(url).is_some_and(|(host, _)| is_musescore_host(host))
}

pub fn canonical_score_url(url: &str) -> Option<String> {
    let (host, rest) = https_host_and_rest(url)?;
    if host != MUSESCORE_HOST {
        return None;
    }
    let path = rest.split(['?', '#']).next().unwrap_or("").trim_end_matches('/');
    let segments: Vec<&str> = path.trim_start_matches('/').split('/').collect();
    let count = segments.len();
    let prefix_count = count.checked_sub(2)?;
    let is_score_tail = segments[count - 2] == SCORES_SEGMENT
        && !segments[count - 1].is_empty()
        && segments[count - 1].chars().all(|c| c.is_ascii_digit());
    let has_owner = (1..=2).contains(&prefix_count) && segments[..prefix_count].iter().all(|s| !s.is_empty());
    (is_score_tail && has_owner).then(|| format!("{HTTPS_PREFIX}{host}{path}"))
}

pub fn score_meta_from_title(title: &str) -> Option<ScoreMeta> {
    let json = title.strip_prefix(SCORE_TITLE_PREFIX)?;
    let value: serde_json::Value = serde_json::from_str(json).ok()?;
    let url = canonical_score_url(value.get("url")?.as_str()?)?;
    let author = value
        .get("author")
        .and_then(|a| a.as_str())
        .map(|a| a.trim().chars().take(MAX_AUTHOR_CHARS).collect::<String>())
        .filter(|a| !a.is_empty());
    Some(ScoreMeta { url, author })
}

fn is_reserved_device_name(stem: &str) -> bool {
    let upper = stem.to_ascii_uppercase();
    RESERVED_DEVICE_NAMES.contains(&upper.as_str())
        || NUMBERED_DEVICE_PREFIXES.iter().any(|prefix| {
            upper
                .strip_prefix(prefix)
                .is_some_and(|n| n.len() == 1 && n.chars().all(|c| ('1'..='9').contains(&c)))
        })
}

pub fn midi_file_name(suggested: &str) -> Option<String> {
    let last = suggested.rsplit(['/', '\\']).next().unwrap_or("");
    let cleaned: String = last
        .chars()
        .map(|c| if c.is_control() || FORBIDDEN_FILE_CHARS.contains(&c) { REPLACEMENT_CHAR } else { c })
        .collect();
    let (stem, extension) = cleaned.rsplit_once('.')?;
    if !MIDI_EXTENSIONS.contains(&extension.to_ascii_lowercase().as_str()) {
        return None;
    }
    let trim = |s: &str| s.trim_matches(|c| c == ' ' || c == '.').to_string();
    let mut stem = trim(stem);
    if stem.is_empty() {
        return None;
    }
    if is_reserved_device_name(&stem) {
        stem.push(REPLACEMENT_CHAR);
    }
    let stem = trim(&stem.chars().take(MAX_FILE_NAME_CHARS).collect::<String>());
    (!stem.is_empty()).then(|| format!("{stem}.{extension}"))
}

pub fn unique_destination(dir: &Path, file_name: &str) -> PathBuf {
    let first = dir.join(file_name);
    if !first.exists() {
        return first;
    }
    let (stem, extension) = file_name.rsplit_once('.').unwrap_or((file_name, ""));
    let mut number = FIRST_DUPLICATE_NUMBER;
    loop {
        let candidate = dir.join(format!("{stem} ({number}).{extension}"));
        if !candidate.exists() {
            return candidate;
        }
        number += 1;
    }
}

pub fn decide_download(midi_dir: &Path, suggested: &Path) -> Option<PathBuf> {
    if !midi_dir.is_dir() {
        return None;
    }
    let name = midi_file_name(&suggested.to_string_lossy())?;
    Some(unique_destination(midi_dir, &name))
}

pub fn origin_for_download(meta: Option<&ScoreMeta>, page_url: &str) -> Option<SongOrigin> {
    let page = canonical_score_url(page_url)?;
    match meta {
        Some(meta) if meta.url == page => Some(SongOrigin { url: page, author: meta.author.clone() }),
        _ => Some(SongOrigin { url: page, author: None }),
    }
}

#[derive(Debug, PartialEq, Eq)]
pub enum DownloadOutcome {
    Added(PathBuf, SongOrigin),
    Failed,
    Unrelated,
}

#[derive(Debug, Default)]
pub struct DownloadTracker {
    meta: Option<ScoreMeta>,
    pending: Option<(PathBuf, SongOrigin)>,
}

impl DownloadTracker {
    pub fn note_title(&mut self, title: &str) {
        if let Some(meta) = score_meta_from_title(title) {
            self.meta = Some(meta);
        }
    }

    pub fn request(&mut self, midi_dir: &Path, page_url: &str, suggested: &Path) -> Option<PathBuf> {
        let origin = origin_for_download(self.meta.as_ref(), page_url)?;
        let destination = decide_download(midi_dir, suggested)?;
        self.pending = Some((destination.clone(), origin));
        Some(destination)
    }

    pub fn finish(&mut self, path: Option<&Path>, success: bool) -> DownloadOutcome {
        match self.pending.take() {
            None => DownloadOutcome::Unrelated,
            Some((destination, origin)) if success && path == Some(destination.as_path()) => {
                DownloadOutcome::Added(destination, origin)
            }
            Some(_) => DownloadOutcome::Failed,
        }
    }
}

pub fn init_script(userscript: &str) -> String {
    let config = serde_json::json!({
        "titlePrefix": SCORE_TITLE_PREFIX,
        "scorePathPattern": SCORE_PATH_PATTERN,
        "hosts": [MUSESCORE_HOST],
        "restoreMs": TITLE_RESTORE_MS,
        "pollMs": BUTTON_POLL_MS,
        "maxWaitMs": BUTTON_MAX_WAIT_MS,
        "midiLabel": MIDI_BUTTON_LABEL,
        "buttonId": BUTTON_ID,
        "buttonCss": BUTTON_CSS,
        "defaultMethod": DEFAULT_HTTP_METHOD,
        "userscriptVersion": USERSCRIPT_VERSION_FALLBACK,
        "userscriptHomepage": USERSCRIPT_HOMEPAGE,
        "labels": {
            "idle": LABEL_IDLE,
            "busy": LABEL_BUSY,
            "done": LABEL_DONE,
            "failed": LABEL_FAILED,
            "missing": LABEL_MISSING,
        },
    });
    format!(
        "(function () {{\n\
         const win = window;\n\
         const config = {config};\n\
         const bridge = {bridge}(config, win);\n\
         const GM = {shim};\n\
         const unsafeWindow = win;\n\
         const isMusescore = /(^|\\.)musescore\\.com$/.test(win.location.hostname) && /^\\/[^/]+\\/.+/.test(win.location.pathname);\n\
         function runUserscript() {{\n{userscript}\n}}\n\
         function ready() {{\n\
         bridge.install();\n\
         if (isMusescore) {{ runUserscript(); }}\n\
         }}\n\
         if (win.document.readyState === 'loading') {{ win.document.addEventListener('DOMContentLoaded', ready, {{ once: true }}); }} else {{ ready(); }}\n\
         }})();\n",
        bridge = BRIDGE_SCRIPT.trim(),
        shim = SHIM_SCRIPT.trim(),
    )
}

#[cfg(test)]
mod tests;
