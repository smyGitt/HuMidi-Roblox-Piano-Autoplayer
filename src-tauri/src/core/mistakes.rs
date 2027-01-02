//! Where a player is likely to slip: fast passages and busy independent hands
//! more, figures repeated over and over less.

use crate::core::config::PlaybackConfig;
use crate::core::models::Note;

/// Notes struck this close together are one movement of the hand.
const CHORD: f64 = 0.03;
/// Gaps between strikes, in seconds: nothing is hard above the first, and
/// everything is at the second.
const SLOW: f64 = 0.5;
const FAST: f64 = 0.08;
/// How far back a repeating figure is looked for, in strikes.
const FIGURE: usize = 8;
/// The other hand counts as busy when it strikes within this of a note.
const TOGETHER: f64 = 0.5;

struct Strike {
    time: f64,
    pitches: Vec<i32>,
    notes: Vec<usize>,
}

fn strikes(notes: &[Note], hand: &str) -> Vec<Strike> {
    let mut found: Vec<Strike> = Vec::new();
    for (index, note) in notes.iter().enumerate().filter(|(_, n)| n.hand == hand) {
        match found.last_mut().filter(|s| note.start_time - s.time < CHORD) {
            Some(strike) => {
                strike.pitches.push(note.pitch);
                strike.notes.push(index);
            }
            None => found.push(Strike { time: note.start_time, pitches: vec![note.pitch], notes: vec![index] }),
        }
    }
    for strike in &mut found {
        strike.pitches.sort_unstable();
    }
    found
}

/// This strike and the one before it both came up the same number of strikes ago.
fn repeats(strikes: &[Strike], i: usize) -> bool {
    (1..=FIGURE).any(|back| {
        i > back && strikes[i].pitches == strikes[i - back].pitches && strikes[i - 1].pitches == strikes[i - 1 - back].pitches
    })
}

/// A factor on the mistake chance for every note. `notes` is sorted by start.
pub fn mistake_weights(config: &PlaybackConfig, notes: &[Note]) -> Vec<f64> {
    let share = |percent: f64| percent.clamp(0.0, 100.0) / 100.0;
    let speed = share(config.mistake_speed);
    let repeat = share(config.mistake_repeat);
    let hands = share(config.mistake_hands);
    let mut weights = vec![1.0; notes.len()];
    let sides = [strikes(notes, "left"), strikes(notes, "right")];
    for (side, own) in sides.iter().enumerate() {
        let other = &sides[1 - side];
        for (i, strike) in own.iter().enumerate() {
            let before = i.checked_sub(1).map(|p| strike.time - own[p].time);
            let after = own.get(i + 1).map(|n| n.time - strike.time);
            let gap = before.into_iter().chain(after).fold(SLOW, f64::min);
            let fast = ((SLOW - gap) / (SLOW - FAST)).clamp(0.0, 1.0);
            // At full effect a slow note has a quarter of the chance, a very fast one 2.5 times.
            let mut weight = 1.0 + speed * (0.25 + 2.25 * fast - 1.0);
            if repeats(own, i) {
                weight *= 1.0 - 0.8 * repeat;
            } else {
                let first = other.partition_point(|s| s.time < strike.time - TOGETHER);
                let busy = other[first..].iter().take_while(|s| s.time <= strike.time + TOGETHER).count();
                weight *= 1.0 + hands * (busy as f64 / 2.0).min(1.0);
            }
            for &note in &strike.notes {
                weights[note] = weight;
            }
        }
    }
    weights
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(pitch: i32, start: f64, hand: &str) -> Note {
        Note { id: 0, pitch, velocity: 80, start_time: start, duration: 0.05, hand: hand.to_string(), original_track_index: 0, channel: 0 }
    }

    fn line(pitches: &[i32], gap: f64, hand: &str) -> Vec<Note> {
        pitches.iter().enumerate().map(|(i, &p)| note(p, i as f64 * gap, hand)).collect()
    }

    fn config() -> PlaybackConfig {
        PlaybackConfig { mistake_speed: 100.0, mistake_repeat: 100.0, mistake_hands: 100.0, ..PlaybackConfig::default() }
    }

    #[test]
    fn fast_notes_slip_more_than_slow_ones() {
        let slow = mistake_weights(&config(), &line(&[60, 62, 64, 65], 1.0, "right"));
        let fast = mistake_weights(&config(), &line(&[60, 62, 64, 65], 0.08, "right"));
        assert!(fast[1] > slow[1] * 5.0);
    }

    #[test]
    fn a_repeated_figure_is_safer_than_new_notes() {
        let ostinato = mistake_weights(&config(), &line(&[40, 47, 40, 47, 40, 47], 0.2, "left"));
        assert!(ostinato[5] < ostinato[1] / 2.0);
    }

    #[test]
    fn a_wandering_hand_over_a_steady_one_slips_more_than_alone() {
        let melody = line(&[72, 76, 74, 79], 0.2, "right");
        let alone = mistake_weights(&config(), &melody);
        let mut both = line(&[40, 47, 40, 47], 0.2, "left");
        both.extend(melody);
        both.sort_by(|a, b| a.start_time.total_cmp(&b.start_time));
        let together = mistake_weights(&config(), &both);
        let first_melody = both.iter().position(|n| n.hand == "right").unwrap();
        assert!(together[first_melody] > alone[0]);
    }

    #[test]
    fn with_the_effects_at_zero_every_note_is_equal() {
        let weights = mistake_weights(&PlaybackConfig::default(), &line(&[60, 60, 60], 0.05, "right"));
        assert!(weights.iter().all(|&w| w == 1.0));
    }
}
