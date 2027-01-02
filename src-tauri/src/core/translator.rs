use std::collections::HashMap;

use crate::core::midi::{KeyMapper, Modifier, TempoMap};
use crate::core::models::Note;

fn shift_num_to_symbol() -> HashMap<char, char> {
    KeyMapper::SYMBOL_MAP
        .iter()
        .map(|&(symbol, digit)| (digit, symbol))
        .collect()
}

fn build_pitch_to_char(key_mapper: &KeyMapper) -> HashMap<i32, char> {
    let shift_map = shift_num_to_symbol();
    let mut result = HashMap::new();
    for (pitch, data) in key_mapper.entries() {
        if data.modifiers.contains(&Modifier::Ctrl) {
            continue;
        }
        if data.modifiers.is_empty() {
            result.insert(pitch, data.key);
        } else if data.modifiers.contains(&Modifier::Shift) {
            if data.key.is_alphabetic() {
                result.insert(pitch, data.key.to_ascii_uppercase());
            } else if let Some(&symbol) = shift_map.get(&data.key) {
                result.insert(pitch, symbol);
            }
        }
    }
    result
}

fn build_char_to_pitch(key_mapper: &KeyMapper) -> HashMap<char, i32> {
    let pitch_to_char = build_pitch_to_char(key_mapper);
    let mut pitches: Vec<i32> = pitch_to_char.keys().copied().collect();
    pitches.sort_unstable();

    let mut result = HashMap::new();
    for pitch in pitches {
        let ch = pitch_to_char[&pitch];
        result.entry(ch).or_insert(pitch);
    }
    result
}

fn build_ctrl_char_to_pitch() -> HashMap<char, i32> {
    let low = KeyMapper::LEFT_CTRL_KEYS
        .chars()
        .zip(KeyMapper::PITCH_START_LEFT..);
    let high = KeyMapper::RIGHT_CTRL_KEYS
        .chars()
        .zip(KeyMapper::PITCH_START_RIGHT..);
    low.chain(high).collect()
}

fn estimate_bpm(tempo_map: &TempoMap) -> f64 {
    if tempo_map.events().is_empty() {
        return 120.0;
    }
    60_000_000.0 / tempo_map.events()[0].1 as f64
}

const PIPE_TICKS: u32 = 9;
const TICK_EPSILON: f64 = 1e-9;

#[derive(Debug, Clone, PartialEq)]
enum Strike {
    Chord(Vec<char>),
    Run(Vec<char>),
    Cut,
}

#[derive(Debug, Clone, PartialEq)]
enum SheetLine<'a> {
    Notes(&'a str),
    Transpose(i32),
    Text,
}

fn classify_line(line: &str) -> SheetLine<'_> {
    let trimmed = line.trim();
    if trimmed.starts_with('#') || trimmed.starts_with("//") {
        return SheetLine::Text;
    }
    let lower = trimmed.to_ascii_lowercase();
    if let Some(rest) = lower.strip_prefix("transpose") {
        let digits_at = rest.find(|c: char| c.is_ascii_digit());
        return match digits_at {
            Some(at) => {
                let negative = rest[..at].trim_end().ends_with('-');
                let value: String = rest[at..]
                    .chars()
                    .take_while(|c| c.is_ascii_digit())
                    .collect();
                let n: i32 = value.parse().unwrap_or(0);
                SheetLine::Transpose(if negative { -n } else { n })
            }
            None => SheetLine::Text,
        };
    }
    if let Some(colon) = trimmed.find(':') {
        let head = &trimmed[..colon];
        let is_words = head.chars().all(|c| c.is_ascii_alphabetic() || c == ' ')
            && head.split_whitespace().any(|w| w.len() >= 3);
        if is_words && head.chars().next().is_some_and(|c| c.is_ascii_alphabetic()) {
            return SheetLine::Text;
        }
    }
    SheetLine::Notes(line)
}

pub struct VirtualPianoFormat;

impl VirtualPianoFormat {
    pub const NAME: &'static str = "Virtual Piano";
    pub const MAX_DASHES: u32 = 8;
    pub const MAX_REST_RUN: u32 = 64;
    pub const CTRL_SEPARATOR: char = ':';

    fn parse_line(line: &str) -> (Vec<(u32, Strike)>, u32) {
        let chars: Vec<char> = line.chars().filter(|&c| c != '\r').collect();
        let mut strikes = Vec::new();
        let mut tick = 0u32;
        let mut rest_run = 0u32;
        let mut i = 0usize;
        while i < chars.len() {
            let c = chars[i];
            let is_rest = c.is_whitespace() || c == '-';
            if !is_rest {
                rest_run = 0;
            }
            let close = match c {
                '[' => Some(']'),
                '{' => Some('}'),
                _ => None,
            };
            if let Some(close) = close {
                let group = chars[i + 1..]
                    .iter()
                    .position(|&x| x == close)
                    .map(|offset| (offset, &chars[i + 1..i + 1 + offset]))
                    .filter(|(_, inner)| c == '{' || !inner.iter().any(|x| x.is_whitespace()));
                if let Some((offset, inner)) = group {
                    let keys: Vec<char> = inner
                        .iter()
                        .copied()
                        .filter(|c| !c.is_whitespace())
                        .collect();
                    if keys.is_empty() {
                        strikes.push((tick, Strike::Cut));
                    } else if c == '{' {
                        strikes.push((tick, Strike::Run(keys)));
                    } else {
                        strikes.push((tick, Strike::Chord(keys)));
                    }
                    tick += 1;
                    i += offset + 2;
                    continue;
                }
            }
            match c {
                '|' => {
                    strikes.push((tick, Strike::Cut));
                    tick += PIPE_TICKS;
                }
                '[' | ']' | '{' | '}' => {
                    strikes.push((tick, Strike::Cut));
                    tick += 1;
                }
                _ if is_rest => {
                    if rest_run < Self::MAX_REST_RUN {
                        tick += 1;
                    }
                    rest_run += 1;
                }
                c => {
                    strikes.push((tick, Strike::Chord(vec![c])));
                    tick += 1;
                }
            }
            i += 1;
        }
        (strikes, tick)
    }

    fn token_pitches(
        keys: &[char],
        char_to_pitch: &HashMap<char, i32>,
        ctrl_char_to_pitch: &HashMap<char, i32>,
    ) -> Vec<i32> {
        let (normal, ctrl) = match keys.iter().position(|&c| c == Self::CTRL_SEPARATOR) {
            Some(at) => (&keys[..at], &keys[at + 1..]),
            None => (keys, &keys[keys.len()..]),
        };
        let mut pitches: Vec<i32> = normal
            .iter()
            .filter_map(|c| char_to_pitch.get(c).copied())
            .collect();
        pitches.extend(ctrl.iter().filter_map(|c| ctrl_char_to_pitch.get(c).copied()));
        pitches
    }

    pub fn parse(text: &str, bpm: f64, key_mapper: &KeyMapper) -> Vec<Note> {
        let char_to_pitch = build_char_to_pitch(key_mapper);
        let ctrl_char_to_pitch = build_ctrl_char_to_pitch();
        let tick_secs = 60.0 / (bpm * 4.0);

        let mut hits: Vec<(u32, usize, usize, i32)> = Vec::new();
        let mut cut_ticks: Vec<u32> = Vec::new();
        let mut tick = 0u32;
        let mut transpose = 0i32;
        let mut started = false;
        for line in text.trim_start().trim_end_matches(['\r', '\n']).split('\n') {
            let notes_line = match classify_line(line) {
                SheetLine::Transpose(n) => {
                    transpose = n;
                    continue;
                }
                SheetLine::Text => continue,
                SheetLine::Notes(l) => l,
            };
            let (strikes, ticks) = Self::parse_line(notes_line);
            if !started {
                if strikes.is_empty() {
                    continue;
                }
                started = true;
            }
            for (offset, strike) in strikes {
                let (keys, is_run) = match strike {
                    Strike::Chord(k) => (k, false),
                    Strike::Run(k) => (k, true),
                    Strike::Cut => {
                        cut_ticks.push(tick + offset);
                        continue;
                    }
                };
                let pitches: Vec<i32> =
                    Self::token_pitches(&keys, &char_to_pitch, &ctrl_char_to_pitch)
                        .into_iter()
                        .map(|p| p + transpose)
                        .collect();
                let len = pitches.len();
                if len == 0 {
                    cut_ticks.push(tick + offset);
                }
                for (pos, pitch) in pitches.into_iter().enumerate() {
                    hits.push((
                        tick + offset,
                        if is_run { pos } else { 0 },
                        if is_run { len } else { 1 },
                        pitch,
                    ));
                }
            }
            tick += ticks + 1;
        }

        let sheet_end = tick.saturating_sub(1) as f64;
        let starts: Vec<f64> = hits
            .iter()
            .map(|&(t, pos, len, _)| t as f64 + pos as f64 / len as f64)
            .collect();
        let mut onsets = starts.clone();
        onsets.sort_by(|a, b| a.partial_cmp(b).unwrap());
        onsets.dedup_by(|a, b| (*a - *b).abs() < TICK_EPSILON);
        cut_ticks.sort_unstable();
        let cuts: Vec<f64> = cut_ticks.into_iter().map(f64::from).collect();

        hits.iter()
            .zip(starts)
            .enumerate()
            .map(|(id, (&(_, _, _, pitch), start))| {
                let next_onset = onsets.partition_point(|&o| o <= start + TICK_EPSILON);
                let next_cut = cuts.partition_point(|&c| c <= start + TICK_EPSILON);
                let end = [onsets.get(next_onset), cuts.get(next_cut)]
                    .into_iter()
                    .flatten()
                    .fold(sheet_end, |end, &t| end.min(t));
                Note {
                    id: id as i32,
                    pitch,
                    velocity: 64,
                    start_time: start * tick_secs,
                    duration: (end - start) * tick_secs,
                    hand: "unknown".to_string(),
                    original_track_index: 0,
                    channel: 0,
                }
            })
            .collect()
    }

    fn gap_text(gap: i64) -> String {
        let fill = (gap - 1).max(0) as usize;
        if fill == 0 {
            return String::new();
        }
        let mut s = String::new();
        if fill.is_multiple_of(2) {
            s.push('-');
        }
        s.push(' ');
        s.push_str(&"- ".repeat((fill - 1) / 2));
        s
    }

    pub fn serialize(notes: &[Note], key_mapper: &KeyMapper, tempo_map: &TempoMap) -> String {
        if notes.is_empty() {
            return String::new();
        }

        let pitch_to_char = build_pitch_to_char(key_mapper);
        let avg_bpm = estimate_bpm(tempo_map);
        let tick_secs = 60.0 / (avg_bpm * 4.0);

        let mut sorted_notes: Vec<&Note> = notes.iter().collect();
        sorted_notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());

        let mut groups: HashMap<i64, Vec<char>> = HashMap::new();
        for note in sorted_notes {
            let Some(&ch) = pitch_to_char.get(&note.pitch) else {
                continue;
            };
            let q = (note.start_time / tick_secs).round() as i64;
            let chars = groups.entry(q).or_default();
            if !chars.contains(&ch) {
                chars.push(ch);
            }
        }

        if groups.is_empty() {
            return "# No mappable notes found (all notes may be out of range or on Ctrl keys)."
                .to_string();
        }

        let mut ticks: Vec<i64> = groups.keys().copied().collect();
        ticks.sort_unstable();

        let mut text = String::new();
        let mut line_len = 0usize;
        let mut prev: Option<i64> = None;
        for q in ticks {
            let chars = &groups[&q];
            let token = if chars.len() == 1 {
                chars[0].to_string()
            } else {
                format!("[{}]", chars.iter().collect::<String>())
            };
            if let Some(p) = prev {
                let gap = Self::gap_text(q - p);
                let gap_len = gap.chars().count();
                if line_len + gap_len + token.len() > 80 && gap.ends_with(' ') {
                    text.push_str(&gap[..gap.len() - 1]);
                    text.push('\n');
                    line_len = 0;
                } else {
                    text.push_str(&gap);
                    line_len += gap_len;
                }
            }
            text.push_str(&token);
            line_len += token.len();
            prev = Some(q);
        }
        text
    }
}

pub struct FormatRegistry;

impl FormatRegistry {
    pub fn names() -> Vec<&'static str> {
        vec![VirtualPianoFormat::NAME]
    }

    pub fn get(name: &str) -> Option<&'static str> {
        if name == VirtualPianoFormat::NAME {
            Some(VirtualPianoFormat::NAME)
        } else {
            None
        }
    }
}

#[cfg(test)]
mod tests;
