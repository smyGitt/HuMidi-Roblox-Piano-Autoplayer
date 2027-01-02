use crate::core::compiler::{echo_notes, events_with_echoes};
use crate::core::config::PlaybackConfig;
use crate::core::midi::TempoMap;
use crate::core::models::Note;

fn delayed(beats: f64, repeats: i32) -> PlaybackConfig {
    PlaybackConfig { live_delay: true, live_delay_beats: beats, live_delay_repeats: repeats, ..Default::default() }
}

#[test]
fn echoes_keep_pitch_and_velocity_and_follow_the_tempo() {
    // 120 BPM for two seconds (four beats), then 60 BPM.
    let tempo = TempoMap::new(vec![(0.0, 500_000), (2.0, 1_000_000)], vec![]);
    let played = [Note::new(1, 60, 93, 1.5, 0.25)];
    let echoes = echo_notes(&delayed(1.0, 2), &tempo, &played);
    assert_eq!(echoes.len(), 2);
    assert!((echoes[0].start_time - 2.0).abs() < 1e-9);
    assert!((echoes[1].start_time - 3.0).abs() < 1e-9);
    assert!((echoes[0].duration - 0.5).abs() < 1e-9);
    assert!(echoes.iter().all(|n| n.pitch == 60 && n.velocity == 93 && n.hand == "echo"));
}

#[test]
fn off_means_nothing_changes() {
    let tempo = TempoMap::new(vec![(0.0, 500_000)], vec![]);
    let played = [Note::new(1, 60, 93, 0.0, 1.0)];
    assert!(echo_notes(&PlaybackConfig::default(), &tempo, &played).is_empty());
}

#[test]
fn a_repeat_over_a_held_note_strikes_it_again() {
    let tempo = TempoMap::new(vec![(0.0, 500_000)], vec![]);
    let config = delayed(1.0, 1);
    let played = [Note::new(1, 60, 80, 0.0, 2.0)];
    let events = events_with_echoes(&config, &played, &echo_notes(&config, &tempo, &played));
    let order: Vec<&str> = events.iter().map(|e| e.action.as_str()).collect();
    assert_eq!(order, ["press", "release", "press", "release"]);
    assert!(events[1].time < events[2].time);
}
