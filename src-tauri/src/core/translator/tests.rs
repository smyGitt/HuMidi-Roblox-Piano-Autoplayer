use super::*;

fn mapper() -> KeyMapper {
    KeyMapper::new(false)
}

fn tempo_map_120() -> TempoMap {
    TempoMap::new(vec![(0.0, 500_000)], vec![])
}

fn chord(keys: &str) -> Strike {
    Strike::Chord(keys.chars().collect())
}

fn starts(notes: &[Note]) -> Vec<f64> {
    notes.iter().map(|n| n.start_time).collect()
}

mod test_parse_line {
    use super::*;

    #[test]
    fn test_each_character_takes_one_tick() {
        let (strikes, ticks) = VirtualPianoFormat::parse_line("a s");
        assert_eq!(strikes, vec![(0, chord("a")), (2, chord("s"))]);
        assert_eq!(ticks, 3);
    }

    #[test]
    fn test_adjacent_notes_are_one_tick_apart() {
        let (strikes, _) = VirtualPianoFormat::parse_line("asd");
        assert_eq!(
            strikes,
            vec![(0, chord("a")), (1, chord("s")), (2, chord("d"))]
        );
    }

    #[test]
    fn test_chord_takes_one_tick() {
        let (strikes, ticks) = VirtualPianoFormat::parse_line("[abc] d");
        assert_eq!(strikes, vec![(0, chord("abc")), (2, chord("d"))]);
        assert_eq!(ticks, 3);
    }

    #[test]
    fn test_dashes_and_extra_spaces_add_rest_ticks() {
        let (attached, _) = VirtualPianoFormat::parse_line("a-- s");
        assert_eq!(attached[1].0, 4);
        let (loose, _) = VirtualPianoFormat::parse_line("a - s");
        assert_eq!(loose[1].0, 4);
        let (spaces, _) = VirtualPianoFormat::parse_line("a   s");
        assert_eq!(spaces[1].0, 4);
    }

    #[test]
    fn test_pipe_is_a_long_pause() {
        let (strikes, _) = VirtualPianoFormat::parse_line("a|s");
        assert_eq!(strikes[1], (1, Strike::Cut));
        assert_eq!(strikes[2].0, 1 + PIPE_TICKS);
    }

    #[test]
    fn test_braces_are_fast_runs_and_brackets_with_spaces_are_not_groups() {
        let (braces, _) = VirtualPianoFormat::parse_line("{abc}");
        assert_eq!(braces, vec![(0, Strike::Run(vec!['a', 'b', 'c']))]);
        let (spaced, _) = VirtualPianoFormat::parse_line("[a b]");
        assert_eq!(
            spaced,
            vec![
                (0, Strike::Cut),
                (1, chord("a")),
                (3, chord("b")),
                (4, Strike::Cut)
            ]
        );
    }

    #[test]
    fn test_unclosed_bracket_is_a_cut_that_takes_a_tick_and_the_keys_follow() {
        let (strikes, _) = VirtualPianoFormat::parse_line("[ab");
        assert_eq!(
            strikes,
            vec![(0, Strike::Cut), (1, chord("a")), (2, chord("b"))]
        );
    }

    #[test]
    fn test_stray_closing_bracket_cuts_and_takes_a_tick() {
        let (strikes, ticks) = VirtualPianoFormat::parse_line("r] r");
        assert_eq!(
            strikes,
            vec![(0, chord("r")), (1, Strike::Cut), (3, chord("r"))]
        );
        assert_eq!(ticks, 4);
    }

    #[test]
    fn test_empty_brackets_take_a_tick_and_play_nothing() {
        let (strikes, ticks) = VirtualPianoFormat::parse_line("[]");
        assert_eq!(strikes, vec![(0, Strike::Cut)]);
        assert_eq!(ticks, 1);

    #[test]
    fn test_dash_run_at_the_cap_keeps_full_duration() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let sheet = format!("{ch}{}", "-".repeat(VirtualPianoFormat::MAX_DASHES as usize));
        let notes = VirtualPianoFormat::parse(&sheet, 60.0, &km);
        let expected = 0.25 * 2f64.powi(VirtualPianoFormat::MAX_DASHES as i32);
        assert_eq!(notes[0].duration, expected);
    }

    #[test]
    fn test_dash_run_beyond_the_cap_is_clamped_to_the_cap() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let sheet = format!("{ch}{}", "-".repeat(VirtualPianoFormat::MAX_DASHES as usize + 21));
        let notes = VirtualPianoFormat::parse(&sheet, 60.0, &km);
        let expected = 0.25 * 2f64.powi(VirtualPianoFormat::MAX_DASHES as i32);
        assert_eq!(notes[0].duration, expected);
    }

    #[test]
    fn test_clamped_dash_run_is_fully_consumed_before_the_next_note() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let next = km.get_key_for_pitch(62).unwrap();
        let dashes = "-".repeat(VirtualPianoFormat::MAX_DASHES as usize + 21);
        let notes = VirtualPianoFormat::parse(&format!("{ch}{dashes}{next}"), 60.0, &km);
        assert_eq!(notes.len(), 2);
        assert_eq!(notes[1].pitch, 62);
        assert_eq!(notes[1].start_time, notes[0].duration);
    }

    #[test]
    fn test_clamped_chord_dash_run() {
        let km = mapper();
        let a = km.get_key_for_pitch(60).unwrap();
        let b = km.get_key_for_pitch(64).unwrap();
        let dashes = "-".repeat(VirtualPianoFormat::MAX_DASHES as usize + 21);
        let notes = VirtualPianoFormat::parse(&format!("[{a}{b}]{dashes}"), 60.0, &km);
        let expected = 0.25 * 2f64.powi(VirtualPianoFormat::MAX_DASHES as i32);
        assert_eq!(notes.len(), 2);
        assert!(notes.iter().all(|n| n.duration == expected));
    }
    }
}

mod test_classify_line {
    use super::*;

    #[test]
    fn test_transpose_headers() {
        assert_eq!(classify_line("Transpose by: -1"), SheetLine::Transpose(-1));
        assert_eq!(classify_line("Transpose by: 1"), SheetLine::Transpose(1));
        assert_eq!(classify_line("  transpose: +2 "), SheetLine::Transpose(2));
        assert_eq!(classify_line("Transpose+4"), SheetLine::Transpose(4));
        assert_eq!(
            classify_line("Transpose by: -12"),
            SheetLine::Transpose(-12)
        );
    }

    #[test]
    fn test_other_text_lines() {
        assert_eq!(classify_line("Tempo: 140"), SheetLine::Text);
        assert_eq!(classify_line("Note: play softly"), SheetLine::Text);
        assert_eq!(classify_line("# comment"), SheetLine::Text);
        assert_eq!(classify_line("// comment"), SheetLine::Text);
        assert_eq!(classify_line("Transpose"), SheetLine::Text);
    }

    #[test]
    fn test_note_lines_stay_notes() {
        assert_eq!(
            classify_line("6 [60e] [60e] [6w]"),
            SheetLine::Notes("6 [60e] [60e] [6w]")
        );
        assert_eq!(
            classify_line("[E8t], 1, f-g-"),
            SheetLine::Notes("[E8t], 1, f-g-")
        );
    }
}

mod test_parse {
    use super::*;

    #[test]
    fn test_single_note_pitch_and_timing() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&ch.to_string(), 60.0, &km);
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].pitch, 60);
        assert_eq!(notes[0].start_time, 0.0);
        assert_eq!(notes[0].duration, 0.25);
        assert_eq!(notes[0].velocity, 64);
        assert_eq!(notes[0].hand, "unknown");
    }

    #[test]
    fn test_spaced_notes_are_an_eighth_apart() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("{ch} {ch}"), 60.0, &km);
        assert_eq!(starts(&notes), vec![0.0, 0.5]);
    }

    #[test]
    fn test_note_is_held_until_the_next_strike() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse("a - - s d", 120.0, &km);
        // a at 0, s after two rest steps, d one step later.
        assert_eq!(starts(&notes), vec![0.0, 0.75, 1.0]);
        assert_eq!(notes[0].duration, 0.75);
        assert_eq!(notes[1].duration, 0.25);
        assert_eq!(notes[2].duration, 0.125);
    }

    #[test]
    fn test_dash_lengthens_the_note_before_it() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let plain = VirtualPianoFormat::parse(&format!("{ch} {ch}"), 60.0, &km);
        let dashed = VirtualPianoFormat::parse(&format!("{ch}-- {ch}"), 60.0, &km);
        assert!(dashed[0].duration > plain[0].duration);
    }

    #[test]
    fn test_chord_notes_share_start_time() {
        let km = mapper();
        let p1 = km.get_key_for_pitch(60).unwrap();
        let p2 = km.get_key_for_pitch(62).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("[{p1}{p2}]"), 60.0, &km);
        assert_eq!(notes.len(), 2);
        assert_eq!(notes[0].start_time, notes[1].start_time);
    }

    #[test]
    fn test_fast_run_spreads_inside_one_step() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse("{asd} f", 60.0, &km);
        let s = starts(&notes);
        assert_eq!(s[0], 0.0);
        assert!(s[1] > 0.0 && s[2] > s[1] && s[2] < 0.25);
        assert_eq!(s[3], 0.5);
    }

    #[test]
    fn test_unmapped_char_is_skipped_but_still_takes_a_tick() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("~ {ch}"), 60.0, &km);
        assert_eq!(notes.len(), 1);
        assert_eq!(notes[0].start_time, 0.5);
    }

    #[test]
    fn test_line_break_takes_a_tick_like_a_space() {
        let km = mapper();
        let spaced = VirtualPianoFormat::parse("a s", 120.0, &km);
        let broken = VirtualPianoFormat::parse("a\ns", 120.0, &km);
        assert_eq!(starts(&spaced), starts(&broken));
    }

    #[test]
    fn test_windows_line_endings_time_like_unix_ones() {
        let km = mapper();
        let unix = VirtualPianoFormat::parse("a s\nd f", 120.0, &km);
        let windows = VirtualPianoFormat::parse("a s\r\nd f", 120.0, &km);
        assert_eq!(starts(&unix), starts(&windows));
    }

    #[test]
    fn test_blank_line_adds_a_rest() {
        let km = mapper();
        let one = VirtualPianoFormat::parse("a\ns", 120.0, &km);
        let blank = VirtualPianoFormat::parse("a\n\ns", 120.0, &km);
        assert!(blank[1].start_time > one[1].start_time);
    }

    #[test]
    fn test_transpose_header_plays_nothing_and_shifts_the_lines_after_it() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(
            &format!("Transpose by: -1\n\n{ch}\nTranspose by: 2\n{ch}"),
            120.0,
            &km,
        );
        assert_eq!(
            notes.iter().map(|n| n.pitch).collect::<Vec<_>>(),
            vec![59, 62]
        );
        assert_eq!(notes[0].start_time, 0.0);
    }

    #[test]
    fn test_text_header_lines_play_nothing() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse("Tempo: 140\na s", 120.0, &km);
        assert_eq!(notes.len(), 2);
        assert_eq!(notes[0].start_time, 0.0);
    }

    #[test]
    fn test_empty_text_produces_no_notes() {
        let km = mapper();
        assert!(VirtualPianoFormat::parse("", 60.0, &km).is_empty());
    }

    #[test]
    fn test_whitespace_only_text_produces_no_notes() {
        let km = mapper();
        assert!(VirtualPianoFormat::parse("   \n  \n", 60.0, &km).is_empty());
    }

    #[test]
    fn test_note_ids_are_sequential() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("{ch} {ch} {ch}"), 60.0, &km);
        assert_eq!(
            notes.iter().map(|n| n.id).collect::<Vec<_>>(),
            vec![0, 1, 2]
        );
    }

    #[test]
    fn test_higher_bpm_shortens_duration() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let slow = VirtualPianoFormat::parse(&ch.to_string(), 60.0, &km);
        let fast = VirtualPianoFormat::parse(&ch.to_string(), 120.0, &km);
        assert!(fast[0].duration < slow[0].duration);
    }
}

mod test_railgun_sheet {
    use super::*;

    const SHEET: &str = "Transpose by: -1\n\
\n\
6 [60e] [60e] [6w] [0e] 6 [60e] [6w] [6w] [0e]\n\
6 [pfj] [pfj] [ofh] [pfj] [sfl] [ak] [oh]\n\
\n\
Transpose by: 1\n\
\n\
[0o] a f h r u I [oh] G h j";

    #[test]
    fn test_header_is_not_played() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse(SHEET, 120.0, &km);
        let first_line_pitches: Vec<i32> = ['6', '6', '0', 'e']
            .iter()
            .map(|&c| build_char_to_pitch(&km)[&c] - 1)
            .collect();
        let got: Vec<i32> = notes.iter().take(4).map(|n| n.pitch).collect();
        assert_eq!(got, first_line_pitches);
        assert_eq!(notes[0].start_time, 0.0);
    }

    #[test]
    fn test_steps_are_even_eighths_and_lines_continue_the_pulse() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse(SHEET, 120.0, &km);
        let mut onsets = starts(&notes);
        onsets.dedup();
        let expected: Vec<f64> = (0..18).map(|i| i as f64 * 0.25).collect();
        assert_eq!(&onsets[..18], expected.as_slice());
    }

    #[test]
    fn test_blank_lines_and_second_header_add_rest_and_change_transpose() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse(SHEET, 120.0, &km);
        let to_pitch = build_char_to_pitch(&km);
        let a = notes.iter().find(|n| n.start_time == 40.0 * 0.125).unwrap();
        assert_eq!(a.pitch, to_pitch[&'a'] + 1);
        assert_eq!(
            notes.iter().filter(|n| n.start_time == 17.0 * 0.25).count(),
            2
        );
        let last_chord = notes.iter().find(|n| n.start_time == 17.0 * 0.25).unwrap();
        assert_eq!(last_chord.duration, 38.0 * 0.125 - 17.0 * 0.25);
    }
}

mod test_serialize {
    use super::*;

    #[test]
    fn test_empty_notes_returns_empty_string() {
        let km = mapper();
        let tm = tempo_map_120();
        assert_eq!(VirtualPianoFormat::serialize(&[], &km, &tm), "");
    }

    #[test]
    fn test_single_note_round_trips_to_its_char() {
        let km = mapper();
        let tm = tempo_map_120();
        let ch = km.get_key_for_pitch(60).unwrap();
        let note = Note::new(0, 60, 64, 0.0, 0.25);
        assert_eq!(
            VirtualPianoFormat::serialize(&[note], &km, &tm),
            ch.to_string()
        );
    }

    #[test]
    fn test_all_unmappable_notes_produce_fallback_message() {
        let km = mapper();
        let tm = tempo_map_120();
        let note = Note::new(0, 200, 64, 0.0, 0.25);
        let sheet = VirtualPianoFormat::serialize(&[note], &km, &tm);
        assert!(sheet.starts_with("# No mappable notes"));
    }

    #[test]
    fn test_same_quantized_time_groups_into_chord() {
        let km = mapper();
        let tm = tempo_map_120();
        let n1 = Note::new(0, 60, 64, 0.0, 0.25);
        let n2 = Note::new(1, 62, 64, 0.0, 0.25);
        let sheet = VirtualPianoFormat::serialize(&[n1, n2], &km, &tm);
        assert!(sheet.starts_with('['));
        assert!(sheet.contains(']'));
    }

    #[test]
    fn test_gaps_are_written_as_spacing_and_dashes() {
        let km = mapper();
        let tm = tempo_map_120();
        let ch = km.get_key_for_pitch(60).unwrap();
        let at = |ticks: f64| Note::new(0, 60, 64, ticks * 0.125, 0.125);
        let sheet = |gap: f64| VirtualPianoFormat::serialize(&[at(0.0), at(gap)], &km, &tm);
        assert_eq!(sheet(1.0), format!("{ch}{ch}"));
        assert_eq!(sheet(2.0), format!("{ch} {ch}"));
        assert_eq!(sheet(3.0), format!("{ch}- {ch}"));
        assert_eq!(sheet(4.0), format!("{ch} - {ch}"));
        assert_eq!(sheet(5.0), format!("{ch}- - {ch}"));
    }

    #[test]
    fn test_bpm_estimated_from_tempo_map_first_event() {
        let km = mapper();
        let tm_fast = TempoMap::new(vec![(0.0, 250_000)], vec![]);
        let ch = km.get_key_for_pitch(60).unwrap();
        // 240 BPM: a sixteenth is 0.0625 s, so an eighth apart is one space.
        let n1 = Note::new(0, 60, 64, 0.0, 0.125);
        let n2 = Note::new(1, 60, 64, 0.125, 0.125);
        let sheet = VirtualPianoFormat::serialize(&[n1, n2], &km, &tm_fast);
        assert_eq!(sheet, format!("{ch} {ch}"));
    }

    #[test]
    fn test_defaults_to_120_bpm_when_tempo_map_has_no_events() {
        let km = mapper();
        let tm_empty = TempoMap::new(vec![], vec![]);
        let ch = km.get_key_for_pitch(60).unwrap();
        let n1 = Note::new(0, 60, 64, 0.0, 0.25);
        let n2 = Note::new(1, 60, 64, 0.25, 0.25);
        let sheet = VirtualPianoFormat::serialize(&[n1, n2], &km, &tm_empty);
        assert_eq!(sheet, format!("{ch} {ch}"));
    }

    #[test]
    fn test_long_line_wraps_at_eighty_chars() {
        let km = mapper();
        let tm = tempo_map_120();
        let notes: Vec<Note> = (0..60)
            .map(|i| Note::new(i, 60, 64, i as f64 * 0.25, 0.25))
            .collect();
        let sheet = VirtualPianoFormat::serialize(&notes, &km, &tm);
        assert!(sheet.contains('\n'));
        for line in sheet.lines() {
            assert!(line.len() <= 80);
        }
    }
}

mod test_round_trip {
    use super::*;

    #[test]
    fn test_parse_then_serialize_then_parse_keeps_the_timing() {
        let km = mapper();
        let tm = tempo_map_120();
        let text = "6 [60e] [60e] [6w] [0e]- - 6 [60e] asd [6w] | [0e]";
        let first = VirtualPianoFormat::parse(text, 120.0, &km);
        let sheet = VirtualPianoFormat::serialize(&first, &km, &tm);
        let second = VirtualPianoFormat::parse(&sheet, 120.0, &km);
        assert_eq!(starts(&first), starts(&second));
        assert_eq!(
            first.iter().map(|n| n.pitch).collect::<Vec<_>>(),
            second.iter().map(|n| n.pitch).collect::<Vec<_>>()
        );
    }

    #[test]
    fn test_wrapped_lines_keep_the_timing() {
        let km = mapper();
        let tm = tempo_map_120();
        let notes: Vec<Note> = (0..60)
            .map(|i| Note::new(i, 60, 64, i as f64 * 0.25, 0.25))
            .collect();
        let sheet = VirtualPianoFormat::serialize(&notes, &km, &tm);
        let back = VirtualPianoFormat::parse(&sheet, 120.0, &km);
        assert_eq!(starts(&back), starts(&notes));
    }
}

mod test_format_registry {
    use super::*;

    #[test]
    fn test_names_contains_virtual_piano() {
        assert_eq!(FormatRegistry::names(), vec!["Virtual Piano"]);
    }

    #[test]
    fn test_get_known_format() {
        assert_eq!(FormatRegistry::get("Virtual Piano"), Some("Virtual Piano"));
    }

    #[test]
    fn test_get_unknown_format_returns_none() {
        assert_eq!(FormatRegistry::get("Nonexistent"), None);
    }
}

mod test_ctrl_keys {
    use super::*;

    fn mapper() -> KeyMapper {
        KeyMapper::new(false)
    }

    fn pitches(sheet: &str) -> Vec<i32> {
        let km = mapper();
        let mut p: Vec<i32> = VirtualPianoFormat::parse(sheet, 60.0, &km)
            .iter()
            .map(|n| n.pitch)
            .collect();
        p.sort_unstable();
        p
    }

    #[test]
    fn test_colon_right_side_is_the_ctrl_low_octave_keys() {
        assert_eq!(pitches("[:1]"), vec![21]);
        assert_eq!(pitches("[:t]"), vec![35]);
    }

    #[test]
    fn test_colon_right_side_is_the_ctrl_high_octave_keys() {
        assert_eq!(pitches("[:y]"), vec![97]);
        assert_eq!(pitches("[:j]"), vec![108]);
    }

    #[test]
    fn test_colon_left_side_still_uses_the_normal_keys() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        assert_eq!(pitches(&format!("[{ch}:]")), vec![60]);
    }

    #[test]
    fn test_colon_token_mixes_both_sides_in_one_chord() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let sheet = format!("[{ch}:1y]");
        let notes = VirtualPianoFormat::parse(&sheet, 60.0, &km);
        assert_eq!(notes.len(), 3);
        assert!(notes.iter().all(|n| n.start_time == 0.0));
        assert_eq!(pitches(&sheet), vec![21, 60, 97]);
    }

    #[test]
    fn test_colon_token_takes_one_tick() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("[:1][{ch}:]"), 60.0, &km);
        assert_eq!(notes[1].start_time, 0.25);
    }

    #[test]
    fn test_colon_ctrl_note_is_held_until_the_next_strike() {
        let km = mapper();
        let ch = km.get_key_for_pitch(60).unwrap();
        let notes = VirtualPianoFormat::parse(&format!("[:1] {ch}"), 60.0, &km);
        assert_eq!(notes[0].duration, 0.5);
    }

    #[test]
    fn test_colon_right_side_ignores_chars_that_are_not_ctrl_keys() {
        assert!(pitches("[:zA!]").is_empty());
    }

    #[test]
    fn test_extra_colons_are_ignored_after_the_first_split() {
        assert_eq!(pitches("[:1:y]"), vec![21, 97]);
    }

    #[test]
    fn test_colon_outside_brackets_plays_nothing() {
        assert!(pitches("::").is_empty());
    }

    #[test]
    fn test_transpose_shifts_ctrl_notes_too() {
        assert_eq!(pitches("Transpose by: 2\n[:1]"), vec![23]);
    }
}

mod test_rest_run_cap {
    use super::*;

    fn run(len: usize) -> String {
        format!("a{}s", "-".repeat(len))
    }

    #[test]
    fn test_rest_run_at_the_cap_keeps_its_full_length() {
        let (strikes, _) = VirtualPianoFormat::parse_line(&run(VirtualPianoFormat::MAX_REST_RUN as usize));
        assert_eq!(strikes[1].0, 1 + VirtualPianoFormat::MAX_REST_RUN);
    }

    #[test]
    fn test_rest_run_beyond_the_cap_is_clamped() {
        let (strikes, _) = VirtualPianoFormat::parse_line(&run(VirtualPianoFormat::MAX_REST_RUN as usize + 500));
        assert_eq!(strikes[1].0, 1 + VirtualPianoFormat::MAX_REST_RUN);
    }

    #[test]
    fn test_mixed_spaces_and_dashes_share_one_cap() {
        let sheet = format!("a{}{}s", " ".repeat(VirtualPianoFormat::MAX_REST_RUN as usize), "-".repeat(10));
        let (strikes, _) = VirtualPianoFormat::parse_line(&sheet);
        assert_eq!(strikes[1].0, 1 + VirtualPianoFormat::MAX_REST_RUN);
    }

    #[test]
    fn test_a_note_resets_the_run() {
        let sheet = format!("a{}s{}d", "-".repeat(1000), "-".repeat(2));
        let (strikes, _) = VirtualPianoFormat::parse_line(&sheet);
        assert_eq!(strikes[2].0, strikes[1].0 + 3);
    }
}

mod test_note_length_rule {
    use super::*;

    const TICK: f64 = 0.25;

    fn lens(sheet: &str) -> Vec<(f64, f64)> {
        let km = mapper();
        VirtualPianoFormat::parse(sheet, 60.0, &km)
            .iter()
            .map(|n| (n.start_time / TICK, n.duration / TICK))
            .collect()
    }

    #[test]
    fn test_a_bare_note_plays_one_beat() {
        assert_eq!(lens("r"), vec![(0.0, 1.0)]);
    }

    #[test]
    fn test_a_dash_after_a_note_adds_a_beat() {
        assert_eq!(lens("r-"), vec![(0.0, 2.0)]);
        assert_eq!(lens("r--"), vec![(0.0, 3.0)]);
    }

    #[test]
    fn test_a_space_after_a_note_adds_a_beat() {
        assert_eq!(lens("r "), vec![(0.0, 2.0)]);
        assert_eq!(lens("r  "), vec![(0.0, 3.0)]);
    }

    #[test]
    fn test_space_and_dash_do_the_same_thing() {
        assert_eq!(lens("r - r"), lens("r   r"));
        assert_eq!(lens("r-- r"), lens("r   r"));
    }

    #[test]
    fn test_spaced_notes_hold_the_first_two_beats() {
        assert_eq!(lens("r r"), vec![(0.0, 2.0), (2.0, 1.0)]);
    }

    #[test]
    fn test_adjacent_notes_play_one_beat_each() {
        assert_eq!(lens("rr"), vec![(0.0, 1.0), (1.0, 1.0)]);
    }

    #[test]
    fn test_a_closing_bracket_cuts_the_note_and_leaves_the_gap_empty() {
        assert_eq!(lens("r] r"), vec![(0.0, 1.0), (3.0, 1.0)]);
    }

    #[test]
    fn test_an_opening_bracket_cuts_the_note_too() {
        assert_eq!(lens("r- [ r"), vec![(0.0, 3.0), (5.0, 1.0)]);
    }

    #[test]
    fn test_a_chord_token_is_extended_like_a_bare_note() {
        assert_eq!(lens("[rt]-- r"), vec![(0.0, 4.0), (0.0, 4.0), (4.0, 1.0)]);
    }

    #[test]
    fn test_a_bracketed_note_is_the_same_as_a_bare_note() {
        assert_eq!(lens("[r]"), lens("r"));
        assert_eq!(lens("[r]-"), lens("r-"));
        assert_eq!(lens("[r] [r]"), lens("r r"));
        assert_eq!(lens("[r][r]"), lens("rr"));
    }

    #[test]
    fn test_brackets_with_spaces_inside_are_not_a_group() {
        assert_eq!(lens("[r r]"), vec![(1.0, 2.0), (3.0, 1.0)]);
    }

    #[test]
    fn test_a_note_before_a_chord_is_cut_by_it() {
        assert_eq!(lens("r-[tr]"), vec![(0.0, 2.0), (2.0, 1.0), (2.0, 1.0)]);
    }

    #[test]
    fn test_a_symbol_that_is_not_a_key_cuts_the_note() {
        assert_eq!(lens("r - ~ r"), vec![(0.0, 4.0), (6.0, 1.0)]);
    }

    #[test]
    fn test_the_pipe_cuts_the_note() {
        assert_eq!(lens("r|r"), vec![(0.0, 1.0), (1.0 + PIPE_TICKS as f64, 1.0)]);
    }

    #[test]
    fn test_trailing_rests_on_the_last_line_lengthen_the_last_note() {
        assert_eq!(lens("r r--"), vec![(0.0, 2.0), (2.0, 3.0)]);
    }

    #[test]
    fn test_trailing_newlines_do_not_lengthen_the_last_note() {
        assert_eq!(lens("r\n\n"), vec![(0.0, 1.0)]);
        assert_eq!(lens("r\r\n"), vec![(0.0, 1.0)]);
    }

    #[test]
    fn test_a_line_break_extends_a_note_like_a_space() {
        assert_eq!(lens("r\nr"), vec![(0.0, 2.0), (2.0, 1.0)]);
    }

    #[test]
    fn test_a_fast_run_is_extended_like_a_bare_note() {
        let km = mapper();
        let notes = VirtualPianoFormat::parse("{rtr}-", 60.0, &km);
        let ends: Vec<f64> = notes.iter().map(|n| n.start_time + n.duration).collect();
        assert!(ends[0] < ends[1] && ends[1] < ends[2]);
        assert!((ends[2] - 2.0 * TICK).abs() < 1e-9);
    }

    #[test]
    fn test_a_long_rest_run_after_a_chord_is_capped() {
        let sheet = format!("[rt]{}r", "-".repeat(1_000_000));
        let got = lens(&sheet);
        assert_eq!(got[2].0, 1.0 + VirtualPianoFormat::MAX_REST_RUN as f64);
    }

    #[test]
    fn test_a_long_dash_run_after_a_bare_note_holds_at_most_the_cap() {
        let sheet = format!("r{}", "-".repeat(1_000_000));
        let got = lens(&sheet);
        assert_eq!(got[0].1, 1.0 + VirtualPianoFormat::MAX_REST_RUN as f64);
    }
}
