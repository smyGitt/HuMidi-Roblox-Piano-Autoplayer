use std::collections::HashSet;
use std::f64::consts::PI;

use rand::Rng;

use crate::core::config::PlaybackConfig;
use crate::core::midi::get_time_group_indices;
use crate::core::models::{MusicalSection, Note};

const DRIFT_NOISE_SIGMA: f64 = 0.004;

// Seconds between notes: at or under the first a run is flat out, at or over
// the second the hand has all the time it needs.
const RUSH_GAP_FULL: f64 = 0.07;
const RUSH_GAP_NONE: f64 = 0.2;
// Semitones: within the first the notes sit under the hand, past the second the
// move is a deliberate jump rather than a run.
const RUSH_REACH_NEAR: f64 = 4.0;
const RUSH_REACH_FAR: f64 = 12.0;

// Semitones: a chord under this spans one hand position; past this the
// stretch between its notes already reads as a reach.
const LIFT_REACH_NEAR: f64 = 3.0;
const LIFT_REACH_FAR: f64 = 14.0;
// Notes struck together: at or under this it's barely a chord; at or over
// this it's a full-hand position that has to let go to move on.
const LIFT_SIZE_NEAR: f64 = 1.0;
const LIFT_SIZE_FAR: f64 = 5.0;
// Seconds: a note shorter than this is too quick to taper; one held past
// the second is fully free to.
const LIFT_HOLD_SHORT: f64 = 0.12;
const LIFT_HOLD_LONG: f64 = 0.6;

/// 1 at or below `full`, 0 at or above `none`, linear between.
fn fade(value: f64, full: f64, none: f64) -> f64 {
    ((none - value) / (none - full)).clamp(0.0, 1.0)
}

/// 0 at or below `low`, 1 at or above `high`, linear between.
fn rise(value: f64, low: f64, high: f64) -> f64 {
    ((value - low) / (high - low)).clamp(0.0, 1.0)
}

pub fn round_resync_key(t: f64) -> i64 {
    (t * 100.0).round() as i64
}

fn sample_gaussian(rng: &mut impl Rng, mean: f64, std_dev: f64) -> f64 {
    if std_dev <= 0.0 {
        return mean;
    }
    let u1: f64 = rng.random_range(f64::EPSILON..1.0);
    let u2: f64 = rng.random::<f64>();
    let z0 = (-2.0 * u1.ln()).sqrt() * (2.0 * PI * u2).cos();
    mean + z0 * std_dev
}

/// With "Random Accuracy" on, a value anywhere between `low` and `high`, picked
/// again for every chord; otherwise `high`, the plain slider.
fn pick(rng: &mut impl Rng, random: bool, low: f64, high: f64) -> f64 {
    if !random || low >= high {
        return high;
    }
    rng.random_range(low..=high)
}

pub struct Humanizer {
    config: PlaybackConfig,
    pub left_hand_drift: f64,
    pub right_hand_drift: f64,
}

impl Humanizer {
    pub fn new(config: PlaybackConfig) -> Self {
        Humanizer {
            config,
            left_hand_drift: 0.0,
            right_hand_drift: 0.0,
        }
    }

    pub fn apply_to_hand(&mut self, notes: &mut [Note], hand: &str, resync_points: &HashSet<i64>) {
        let vary_timing = self.config.vary_timing;
        let vary_articulation = self.config.vary_articulation;
        let enable_drift = self.config.enable_drift_correction;
        let enable_chord_roll = self.config.enable_chord_roll;

        if !(vary_timing || vary_articulation || enable_drift || enable_chord_roll) {
            return;
        }

        let groups = get_time_group_indices(notes);
        let random = self.config.random_accuracy;

        let mut rng = rand::rng();

        // Read every group's written time before any of them is moved.
        let starts: Vec<f64> = groups.iter().map(|g| notes[g[0]].start_time).collect();
        let mut previous: Option<(f64, f64)> = None; // (written, played)

        for (group_no, group) in groups.into_iter().enumerate() {
            let first_start = starts[group_no];
            let gap_before = group_no.checked_sub(1).map(|i| first_start - starts[i]);
            let gap_after = starts.get(group_no + 1).map(|next| next - first_start);
            let nearest_gap = gap_before.into_iter().chain(gap_after).fold(f64::INFINITY, f64::min);
            let is_resync = resync_points.contains(&round_resync_key(first_start));

            if enable_drift && is_resync {
                let decay = self.config.drift_decay_factor;
                if hand == "left" {
                    self.left_hand_drift *= decay;
                } else {
                    self.right_hand_drift *= decay;
                }
            }

            let mut timing_offset = 0.0;
            if vary_timing {
                // Fast passages get less jitter: a note never moves more than a
                // quarter of the way to its neighbour.
                let amount = pick(&mut rng, random, self.config.timing_variance_min, self.config.timing_variance);
                let sigma = amount.min(nearest_gap / 8.0);
                timing_offset = sample_gaussian(&mut rng, 0.0, sigma);
                timing_offset = timing_offset.clamp(-2.0 * sigma, 2.0 * sigma);
            }

            if enable_chord_roll && group.len() > 1 {
                let ascending = rng.random::<f64>() > 0.2;
                let mut stagger: f64 = rng.random_range(0.004..0.010);
                if let Some(gap) = gap_after {
                    stagger = stagger.min(gap * 0.3 / (group.len() - 1) as f64);
                }
                let mut sorted_group = group.clone();
                sorted_group.sort_by(|&a, &b| {
                    let pitch_a = notes[a].pitch;
                    let pitch_b = notes[b].pitch;
                    if ascending {
                        pitch_a.cmp(&pitch_b)
                    } else {
                        pitch_b.cmp(&pitch_a)
                    }
                });
                for (i, &idx) in sorted_group.iter().enumerate() {
                    notes[idx].start_time += i as f64 * stagger;
                }
            }

            let articulation_scale = if vary_articulation {
                let base = pick(&mut rng, random, self.config.articulation_min, self.config.articulation);
                Some(base - rng.random::<f64>() * 0.1)
            } else {
                None
            };

            let current_drift = if hand == "left" {
                self.left_hand_drift
            } else {
                self.right_hand_drift
            };

            let mut shift = timing_offset;
            if enable_drift {
                shift += current_drift;
            }
            // Drift must not squeeze a note onto the one before it.
            if let Some((written, played)) = previous {
                let earliest = played + (first_start - written) * 0.5;
                shift = shift.max(earliest - first_start);
            }
            previous = Some((first_start, first_start + shift));

            for &idx in &group {
                notes[idx].start_time += shift;
                if let Some(scale) = articulation_scale {
                    notes[idx].duration = (notes[idx].duration * scale).max(0.03);
                }
            }

            if enable_drift {
                let drift_noise = sample_gaussian(&mut rng, 0.0, DRIFT_NOISE_SIGMA);
                if hand == "left" {
                    self.left_hand_drift += drift_noise;
                } else {
                    self.right_hand_drift += drift_noise;
                }
            }
        }
    }

    /// Shortens the tail of a note or chord that looks like a hand about to
    /// let go and move on: the more fingers are down, the wider they're
    /// stretched, or the longer the note is held, the more it gets eaten,
    /// and every note in a chord loses its own amount so the release comes
    /// out staggered rather than a single flat cut.
    pub fn apply_chord_release(&mut self, notes: &mut [Note], _hand: &str) {
        if !self.config.vary_chord_release {
            return;
        }
        let random = self.config.random_accuracy;
        let most = self.config.chord_release.clamp(0.0, 0.9);
        let least = self.config.chord_release_min.clamp(0.0, most);
        if most <= 0.0 {
            return;
        }
        let mut rng = rand::rng();

        for group in get_time_group_indices(notes) {
            let lo = group.iter().map(|&i| notes[i].pitch).min().unwrap_or(0);
            let hi = group.iter().map(|&i| notes[i].pitch).max().unwrap_or(0);
            let size_term = rise(group.len() as f64, LIFT_SIZE_NEAR, LIFT_SIZE_FAR);
            let reach_term = rise(f64::from(hi - lo), LIFT_REACH_NEAR, LIFT_REACH_FAR);
            // A wide or many-fingered chord already reads as a hand position
            // about to move; a lone note only reads that way once it's held.
            let shape = size_term.max(reach_term);

            for &idx in &group {
                let hold_term = rise(notes[idx].duration, LIFT_HOLD_SHORT, LIFT_HOLD_LONG);
                let strength = shape.max(hold_term);
                if rng.random::<f64>() >= strength {
                    continue;
                }
                let ceiling = pick(&mut rng, random, least, most) * strength;
                let cut_fraction = rng.random_range(0.0..=ceiling);
                let duration = notes[idx].duration;
                notes[idx].duration = (duration * (1.0 - cut_fraction)).max(0.03);
            }
        }
    }

    /// Shapes loudness like a player: it wanders gently from note to note, the
    /// top of the right hand sings out and the left hand sits back.
    pub fn apply_velocity(&mut self, notes: &mut [Note], hand: &str) {
        if !self.config.vary_velocity {
            return;
        }
        let random = self.config.random_accuracy;
        let most = self.config.velocity_variance.clamp(0.0, 30.0);
        let least = self.config.velocity_variance_min.clamp(0.0, 30.0);
        let smooth = self.config.velocity_smoothness.clamp(0.0, 95.0) / 100.0;
        let accent = self.config.melody_accent.clamp(0.0, 30.0);
        let softer = self.config.left_hand_softness.clamp(0.0, 30.0);
        let mut rng = rand::rng();
        let mut wander = 0.0;
        let rush = self.config.rush_accent.clamp(0.0, 30.0);
        let mut previous: Option<(f64, f64)> = None; // (start, mean pitch)
        let mut tension = 0.0; // builds up over a run, 0..1

        for group in get_time_group_indices(notes) {
            let start = notes[group[0]].start_time;
            let pitch = group.iter().map(|&i| f64::from(notes[i].pitch)).sum::<f64>() / group.len() as f64;
            let hurried = previous.map_or(0.0, |(before, from)| {
                fade(start - before, RUSH_GAP_FULL, RUSH_GAP_NONE)
                    * fade((pitch - from).abs(), RUSH_REACH_NEAR, RUSH_REACH_FAR)
            });
            previous = Some((start, pitch));
            tension = 0.6 * tension + 0.4 * hurried;
            let sigma = pick(&mut rng, random, least, most);
            // Each step keeps `smooth` of the last one, at the same overall spread.
            let step = sample_gaussian(&mut rng, 0.0, sigma);
            wander = (smooth * wander + (1.0 - smooth * smooth).sqrt() * step).clamp(-2.0 * sigma, 2.0 * sigma);
            let top = group.iter().copied().max_by_key(|&i| notes[i].pitch);

            for &idx in &group {
                let finger = sample_gaussian(&mut rng, 0.0, sigma * 0.25).clamp(-0.5 * sigma, 0.5 * sigma);
                // Hurried fingers hit harder, and less evenly.
                let slip = sample_gaussian(&mut rng, 0.0, rush * 0.3).clamp(-0.6 * rush, 0.6 * rush);
                let mut change = wander + finger + tension * (rush + slip);
                if hand == "left" {
                    change -= softer;
                } else if Some(idx) == top {
                    change += accent;
                }
                let velocity = f64::from(notes[idx].velocity) + change;
                notes[idx].velocity = velocity.round().clamp(1.0, 127.0) as i32;
            }
        }
    }

    pub fn apply_tempo_rubato(&mut self, all_notes: &mut [Note], sections: &[MusicalSection]) {
        if !self.config.enable_tempo_sway {
            return;
        }

        let base_intensity = self.config.tempo_sway_intensity;
        let invert_sway = self.config.invert_tempo_sway;

        let mut note_index: std::collections::HashMap<i32, usize> = std::collections::HashMap::new();
        for (i, note) in all_notes.iter().enumerate() {
            note_index.insert(note.id, i);
        }

        for section in sections {
            let section_duration = section.end_time - section.start_time;
            if section_duration < 1.0 {
                continue;
            }

            let pace_multiplier = match section.pace_label.as_str() {
                "fast" => {
                    if invert_sway {
                        1.5
                    } else {
                        0.25
                    }
                }
                "slow" => {
                    if invert_sway {
                        0.25
                    } else {
                        1.5
                    }
                }
                _ => 1.0,
            };

            let intensity = base_intensity * pace_multiplier;

            for note in &section.notes {
                if let Some(&idx) = note_index.get(&note.id) {
                    let rel_pos = (note.start_time - section.start_time) / section_duration;
                    let shift = (rel_pos * PI).sin() * intensity;
                    all_notes[idx].start_time -= shift;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests;
