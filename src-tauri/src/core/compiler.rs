use std::collections::{HashMap, HashSet};

use rand::Rng;

use crate::core::config::PlaybackConfig;
use crate::core::humanizer::{round_resync_key, Humanizer};
use crate::core::midi::{KeyMapper, TempoMap};
use crate::core::mistakes::mistake_weights;
use crate::core::models::{KeyEvent, MusicalSection, Note};
use crate::core::pedal::model::PedalModel;
use crate::core::pedal::{self, AiThresholds};

/// Strikes of one pitch closer than this are a single key press.
const SAME_STRIKE: f64 = 0.03;
/// Notes this close in time are heard together.
const NEIGHBOUR: f64 = 0.05;

/// The hands are humanized apart, so the same pitch can end up struck twice at
/// once, or released by one hand under the other. `notes` is sorted by start.
fn separate_same_pitch(notes: &mut Vec<Note>) {
    let mut last: HashMap<i32, usize> = HashMap::new();
    let mut kept: Vec<Note> = Vec::with_capacity(notes.len());
    for note in notes.drain(..) {
        if let Some(&i) = last.get(&note.pitch) {
            let earlier = &mut kept[i];
            if note.start_time - earlier.start_time < SAME_STRIKE {
                earlier.duration = earlier.end_time().max(note.end_time()) - earlier.start_time;
                earlier.velocity = earlier.velocity.max(note.velocity);
                continue;
            }
            if note.start_time < earlier.end_time() {
                earlier.duration = note.start_time - earlier.start_time - 0.005;
            }
        }
        last.insert(note.pitch, kept.len());
        kept.push(note);
    }
    *notes = kept;
}

/// The computer key a note is typed on; a black key shares it with a white one.
fn physical_key(mapper: &KeyMapper, pitch: i32) -> Option<char> {
    let key = mapper.get_key_data(pitch)?.key.to_string().chars().next()?;
    let base = KeyMapper::SYMBOL_MAP.iter().find(|&&(symbol, _)| symbol == key);
    Some(base.map_or(key, |&(_, base)| base).to_ascii_lowercase())
}

/// A slip must not land on a note that is sounding, take its key, or cross over
/// into where the other hand is playing.
fn slip_is_clear(mapper: &KeyMapper, notes: &[Note], played: &[Note], at: usize, pitch: i32) -> bool {
    let note = &notes[at];
    let together = |o: &Note| {
        o.start_time < note.end_time() + NEIGHBOUR && o.end_time() > note.start_time - NEIGHBOUR
    };
    let free = |o: &Note| o.pitch != pitch && physical_key(mapper, o.pitch) != physical_key(mapper, pitch);
    let written = notes.iter().enumerate().filter(|&(i, o)| i != at && together(o));
    for (_, other) in written {
        if !free(other) {
            return false;
        }
        if other.hand != note.hand && (pitch - other.pitch).signum() != (note.pitch - other.pitch).signum() {
            return false;
        }
    }
    // Earlier slips are not in `notes`.
    played.iter().filter(|o| together(o)).all(free)
}

/// Longest gap and most repeats the echo will produce.
pub const MAX_DELAY_BEATS: f64 = 8.0;
pub const MAX_DELAY_REPEATS: i32 = 4;

/// Copies of what is actually played (after the humanizer), each `beats` later
/// following the song's own tempo changes. Pitch and velocity are unchanged.
pub fn echo_notes(config: &PlaybackConfig, tempo_map: &TempoMap, played: &[Note]) -> Vec<Note> {
    if !config.live_delay || !config.live_delay_beats.is_finite() || config.live_delay_beats <= 0.0 {
        return Vec::new();
    }
    let beats = config.live_delay_beats.min(MAX_DELAY_BEATS);
    let mut echoes = Vec::new();
    for repeat in 1..=config.live_delay_repeats.clamp(1, MAX_DELAY_REPEATS) {
        let shift = |time: f64| tempo_map.beat_to_time(tempo_map.time_to_beat(time) + beats * f64::from(repeat));
        echoes.extend(played.iter().map(|note| {
            let start_time = shift(note.start_time);
            Note {
                start_time,
                duration: shift(note.end_time()) - start_time,
                hand: "echo".to_string(),
                ..note.clone()
            }
        }));
    }
    echoes.sort_by(|a, b| a.start_time.total_cmp(&b.start_time));
    echoes
}

/// Key events for the played notes together with their echoes. A repeat that
/// lands on a note still sounding strikes it again, as a piano would.
pub fn events_with_echoes(config: &PlaybackConfig, played: &[Note], echoes: &[Note]) -> Vec<KeyEvent> {
    let mut all: Vec<Note> = played.iter().chain(echoes).cloned().collect();
    all.sort_by(|a, b| a.start_time.total_cmp(&b.start_time));
    separate_same_pitch(&mut all);
    let mapper = KeyMapper::new(config.use_88_key_layout);
    let mut events = Vec::with_capacity(all.len() * 2);
    for note in &all {
        let Some(key_data) = mapper.get_key_data(note.pitch) else {
            continue;
        };
        let key = key_data.key.to_string();
        let mut press = KeyEvent::new(note.start_time, 2, "press", &key);
        press.pitch = Some(note.pitch);
        press.velocity = Some(note.velocity);
        events.push(press);
        let mut release = KeyEvent::new(note.end_time(), 4, "release", &key);
        release.pitch = Some(note.pitch);
        events.push(release);
    }
    events.sort();
    events
}

pub fn compile_note_events(
    config: &PlaybackConfig,
    notes: &[Note],
    sections: &[MusicalSection],
) -> (Vec<KeyEvent>, Vec<Note>) {
    let (events, humanized, _) = compile_note_events_with_played(config, notes, sections);
    (events, humanized)
}

pub fn compile_note_events_with_played(
    config: &PlaybackConfig,
    notes: &[Note],
    sections: &[MusicalSection],
) -> (Vec<KeyEvent>, Vec<Note>, Vec<Note>) {
    let mut humanizer = Humanizer::new(config.clone());

    let mut left_hand_notes: Vec<Note> = notes.iter().filter(|n| n.hand == "left").cloned().collect();
    let mut right_hand_notes: Vec<Note> =
        notes.iter().filter(|n| n.hand == "right").cloned().collect();

    let left_times: HashSet<i64> = left_hand_notes
        .iter()
        .map(|n| round_resync_key(n.start_time))
        .collect();
    let right_times: HashSet<i64> = right_hand_notes
        .iter()
        .map(|n| round_resync_key(n.start_time))
        .collect();
    let resync_points: HashSet<i64> = left_times.intersection(&right_times).copied().collect();

    humanizer.apply_velocity(&mut left_hand_notes, "left");
    humanizer.apply_velocity(&mut right_hand_notes, "right");
    humanizer.apply_to_hand(&mut left_hand_notes, "left", &resync_points);
    humanizer.apply_to_hand(&mut right_hand_notes, "right", &resync_points);
    humanizer.apply_chord_release(&mut left_hand_notes, "left");
    humanizer.apply_chord_release(&mut right_hand_notes, "right");

    let mut all_notes: Vec<Note> = left_hand_notes.into_iter().chain(right_hand_notes).collect();
    all_notes.sort_by(|a, b| a.start_time.partial_cmp(&b.start_time).unwrap());

    humanizer.apply_tempo_rubato(&mut all_notes, sections);
    all_notes.sort_by(|a, b| a.start_time.total_cmp(&b.start_time));

    // With nothing humanized the file is played exactly as written.
    if config.vary_timing
        || config.vary_articulation
        || config.vary_chord_release
        || config.enable_drift_correction
        || config.enable_chord_roll
        || config.enable_tempo_sway
        || config.enable_mistakes
    {
        separate_same_pitch(&mut all_notes);
    }

    let mapper = KeyMapper::new(config.use_88_key_layout);
    let use_mistakes = config.enable_mistakes;
    let mistake_chance = config.mistake_chance / 100.0;
    let weights = if use_mistakes { mistake_weights(config, &all_notes) } else { Vec::new() };
    let skip_share = config.mistake_skip / 100.0;
    let reach = config.mistake_reach.clamp(1, 4);
    let mut rng = rand::rng();
    let mut events: Vec<KeyEvent> = Vec::new();
    let mut played: Vec<Note> = Vec::new();

    for (index, note) in all_notes.iter().enumerate() {
        let mut scheduled = false;
        if use_mistakes && rng.random::<f64>() < mistake_chance * weights[index] {
            if rng.random::<f64>() < skip_share {
                continue;
            }
            let slip = (0..8).find_map(|_| {
                get_mistake_pitch(&mut rng, note.pitch, reach)
                    .filter(|&p| slip_is_clear(&mapper, &all_notes, &played, index, p))
            });
            if let Some(mistake_pitch) = slip {
                if let Some(key_data) = mapper.get_key_data(mistake_pitch) {
                    let mk_char = key_data.key.to_string();
                    let mut press = KeyEvent::new(note.start_time, 2, "press", &mk_char);
                    press.pitch = Some(mistake_pitch);
                    press.velocity = Some(note.velocity);
                    events.push(press);
                    let mut release =
                        KeyEvent::new(note.start_time + note.duration, 4, "release", &mk_char);
                    release.pitch = Some(mistake_pitch);
                    events.push(release);
                    played.push(Note {
                        pitch: mistake_pitch,
                        ..note.clone()
                    });
                    scheduled = true;
                }
            }
        }
        if !scheduled {
            if let Some(key_data) = mapper.get_key_data(note.pitch) {
                let key_char = key_data.key.to_string();
                let mut press = KeyEvent::new(note.start_time, 2, "press", &key_char);
                press.pitch = Some(note.pitch);
                press.velocity = Some(note.velocity);
                events.push(press);
                let mut release = KeyEvent::new(note.end_time(), 4, "release", &key_char);
                release.pitch = Some(note.pitch);
                events.push(release);
                played.push(note.clone());
            }
        }
    }

    events.sort();
    (events, all_notes, played)
}

/// Scores written in notation software lift and re-press the pedal about a
/// millisecond apart, which a game can miss, leaving the sustain held.
const REPEDAL_GAP: f64 = 0.03;

pub fn compile_midi_pedal_events(midi_pedal_events: &[(f64, bool)]) -> Vec<KeyEvent> {
    let mut events = midi_pedal_events.to_vec();
    for i in 1..events.len() {
        let (up, is_on) = events[i - 1];
        let (down, next_is_on) = events[i];
        if !is_on && next_is_on && down - up < REPEDAL_GAP {
            // Lift earlier, but never before the press it ends.
            let floor = if i >= 2 { events[i - 2].0 } else { 0.0 };
            events[i - 1].0 = (down - REPEDAL_GAP).max((floor + up) / 2.0);
        }
    }
    events
        .iter()
        .map(|&(time_sec, is_on)| {
            let key_char = if is_on { "down" } else { "up" };
            let priority = if is_on { 1 } else { 0 };
            KeyEvent::new(time_sec, priority, "pedal", key_char)
        })
        .collect()
}

pub fn compile_pedal_events(
    model: Option<&PedalModel>,
    config: &PlaybackConfig,
    humanized_notes: &[Note],
    sections: &[MusicalSection],
    midi_pedal_events: Option<&[(f64, bool)]>,
) -> (Vec<KeyEvent>, Option<AiThresholds>) {
    if let Some(midi_events) = midi_pedal_events {
        if !midi_events.is_empty() && config.use_midi_pedal {
            return (compile_midi_pedal_events(midi_events), None);
        }
    }
    pedal::generate_events(model, config, humanized_notes, sections)
}

pub fn merge_compiled(note_events: &[KeyEvent], pedal_events: &[KeyEvent]) -> Vec<KeyEvent> {
    let mut merged: Vec<KeyEvent> = note_events
        .iter()
        .cloned()
        .chain(pedal_events.iter().cloned())
        .collect();
    merged.sort();
    merged
}

pub fn compile_events(
    model: Option<&PedalModel>,
    config: &PlaybackConfig,
    notes: &[Note],
    sections: &[MusicalSection],
    midi_pedal_events: Option<&[(f64, bool)]>,
) -> (Vec<KeyEvent>, Option<AiThresholds>) {
    let (note_events, humanized_notes) = compile_note_events(config, notes, sections);
    let pedal_notes: &[Note] = if config.pedal_before_humanize {
        notes
    } else {
        &humanized_notes
    };
    let (pedal_events, ai_meta) =
        compile_pedal_events(model, config, pedal_notes, sections, midi_pedal_events);
    (merge_compiled(&note_events, &pedal_events), ai_meta)
}

fn get_mistake_pitch(rng: &mut impl Rng, original_pitch: i32, reach: i32) -> Option<i32> {
    let candidates: Vec<i32> = (-reach..=reach)
        .filter(|&step| step != 0)
        .map(|step| original_pitch + step)
        .collect();
    if KeyMapper::is_black_key(original_pitch) {
        let black_pool: Vec<i32> = candidates
            .iter()
            .copied()
            .filter(|&p| KeyMapper::is_black_key(p))
            .collect();
        let white_pool: Vec<i32> = candidates
            .iter()
            .copied()
            .filter(|&p| !KeyMapper::is_black_key(p))
            .collect();
        let prefer_black = rng.random::<f64>() < 0.5;
        let pool = if prefer_black && !black_pool.is_empty() {
            black_pool
        } else if !prefer_black && !white_pool.is_empty() {
            white_pool
        } else if !black_pool.is_empty() {
            black_pool
        } else {
            white_pool
        };
        if pool.is_empty() {
            None
        } else {
            Some(pool[rng.random_range(0..pool.len())])
        }
    } else {
        let valid: Vec<i32> = candidates
            .iter()
            .copied()
            .filter(|&p| !KeyMapper::is_black_key(p))
            .collect();
        if valid.is_empty() {
            None
        } else {
            Some(valid[rng.random_range(0..valid.len())])
        }
    }
}

#[cfg(test)]
mod tests;

#[cfg(test)]
mod repedal_tests {
    use super::*;

    #[test]
    fn a_quick_repedal_leaves_time_for_the_lift() {
        let events = compile_midi_pedal_events(&[(0.0, true), (2.0, false), (2.001, true), (4.0, false)]);
        assert!((events[1].time - (2.001 - REPEDAL_GAP)).abs() < 1e-9);
        assert_eq!(events[2].time, 2.001);
    }
}
