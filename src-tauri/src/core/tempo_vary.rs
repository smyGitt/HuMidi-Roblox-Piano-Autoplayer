//! A player never holds a tempo exactly. The speed wanders between two limits,
//! and the score is stretched to match before it is humanized, so both hands,
//! the pedal, the echo and the visualizer all follow the same clock.

use rand::Rng;

use crate::core::config::PlaybackConfig;

/// Seconds between the points where a new speed is chosen.
const PHRASE: f64 = 2.0;
/// Resolution of the glide from one speed to the next.
const STEP: f64 = 0.25;
const LIMIT: f64 = 20.0;

pub struct TempoWarp {
    /// Warped time at every `STEP` of the score.
    times: Vec<f64>,
}

impl TempoWarp {
    /// `None` when the setting is off, so the times stay exactly as written.
    pub fn new(config: &PlaybackConfig, length: f64, rng: &mut impl Rng) -> Option<TempoWarp> {
        if !config.vary_tempo || !length.is_finite() || length <= 0.0 {
            return None;
        }
        let low = config.tempo_vary_min.min(config.tempo_vary_max).clamp(-LIMIT, LIMIT);
        let high = config.tempo_vary_min.max(config.tempo_vary_max).clamp(-LIMIT, LIMIT);
        let mut speed = || 1.0 + rng.random_range(low..=high) / 100.0;
        let per_phrase = (PHRASE / STEP) as usize;
        let steps = (length / STEP).ceil() as usize + 1;
        let (mut from, mut to) = (speed(), speed());
        let mut times = vec![0.0];
        for step in 0..steps {
            let within = step % per_phrase;
            if within == 0 && step > 0 {
                (from, to) = (to, speed());
            }
            let now = from + (to - from) * within as f64 / per_phrase as f64;
            times.push(times[step] + STEP / now);
        }
        Some(TempoWarp { times })
    }

    pub fn map(&self, time: f64) -> f64 {
        let position = time.max(0.0) / STEP;
        let index = (position as usize).min(self.times.len() - 2);
        let (a, b) = (self.times[index], self.times[index + 1]);
        a + (b - a) * (position - index as f64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(min: f64, max: f64) -> PlaybackConfig {
        PlaybackConfig { vary_tempo: true, tempo_vary_min: min, tempo_vary_max: max, ..PlaybackConfig::default() }
    }

    #[test]
    fn stays_between_the_limits_and_never_runs_backwards() {
        let warp = TempoWarp::new(&config(-1.0, 2.0), 60.0, &mut rand::rng()).unwrap();
        for i in 0..600 {
            let span = warp.map((i + 1) as f64 * 0.1) - warp.map(i as f64 * 0.1);
            assert!(span >= 0.1 / 1.02 - 1e-9 && span <= 0.1 / 0.99 + 1e-9, "{span}");
        }
    }

    #[test]
    fn a_fixed_range_is_a_plain_tempo_change_and_off_is_nothing() {
        let warp = TempoWarp::new(&config(25.0, 25.0), 10.0, &mut rand::rng()).unwrap();
        assert!((warp.map(10.0) - 10.0 / 1.2).abs() < 1e-9);
        assert!(TempoWarp::new(&PlaybackConfig::default(), 10.0, &mut rand::rng()).is_none());
    }
}
