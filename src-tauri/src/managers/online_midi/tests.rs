use super::*;
use std::path::PathBuf;

const SCORE_URL: &str = "https://musescore.com/user/123/scores/456";

mod test_start_url {
    use super::*;

    #[test]
    fn test_it_is_the_musescore_search_page_without_any_search_term() {
        assert_eq!(START_URL, "https://musescore.com/sheetmusic");
    }

    #[test]
    fn test_the_window_is_allowed_to_stay_on_it() {
        assert!(is_allowed_navigation(START_URL));
    }
}

mod test_is_allowed_navigation {
    use super::*;

    #[test]
    fn test_musescore_pages_are_allowed() {
        assert!(is_allowed_navigation("https://musescore.com/sheetmusic?text=a"));
        assert!(is_allowed_navigation(SCORE_URL));
        assert!(is_allowed_navigation("https://s.musescore.com/x"));
        assert!(is_allowed_navigation("https://musescore.com"));
    }

    #[test]
    fn test_other_sites_are_refused() {
        assert!(!is_allowed_navigation("https://example.com/"));
        assert!(!is_allowed_navigation("https://musescore.com.evil.com/"));
        assert!(!is_allowed_navigation("https://evilmusescore.com/"));
        assert!(!is_allowed_navigation("https://musescore.com@evil.com/"));
    }

    #[test]
    fn test_plain_http_and_other_schemes_are_refused() {
        assert!(!is_allowed_navigation("http://musescore.com/"));
        assert!(!is_allowed_navigation("file:///C:/x"));
        assert!(!is_allowed_navigation("javascript:alert(1)"));
        assert!(!is_allowed_navigation(""));
    }

    #[test]
    fn test_a_port_is_refused() {
        assert!(!is_allowed_navigation("https://musescore.com:8443/"));
    }
}

mod test_canonical_score_url {
    use super::*;

    #[test]
    fn test_a_score_page_keeps_scheme_host_and_path_only() {
        assert_eq!(
            canonical_score_url("https://musescore.com/user/123/scores/456?foo=1#bar").unwrap(),
            SCORE_URL
        );
    }

    #[test]
    fn test_a_trailing_slash_is_dropped() {
        assert_eq!(canonical_score_url("https://musescore.com/user/123/scores/456/").unwrap(), SCORE_URL);
    }

    #[test]
    fn test_a_score_with_a_name_slug_in_the_path_is_accepted() {
        assert_eq!(
            canonical_score_url("https://musescore.com/jane-composer/scores/789").unwrap(),
            "https://musescore.com/jane-composer/scores/789"
        );
    }

    #[test]
    fn test_pages_that_are_not_scores_are_refused() {
        assert_eq!(canonical_score_url("https://musescore.com/sheetmusic?text=a"), None);
        assert_eq!(canonical_score_url("https://musescore.com/user/123"), None);
        assert_eq!(canonical_score_url("https://musescore.com/user/123/scores/"), None);
        assert_eq!(canonical_score_url("https://musescore.com/user/123/scores/abc"), None);
        assert_eq!(canonical_score_url("https://musescore.com/user/123/scores/456/extra"), None);
    }

    #[test]
    fn test_scores_on_other_sites_are_refused() {
        assert_eq!(canonical_score_url("https://example.com/user/123/scores/456"), None);
        assert_eq!(canonical_score_url("http://musescore.com/user/123/scores/456"), None);
    }
}

mod test_score_meta_from_title {
    use super::*;

    fn title(json: &str) -> String {
        format!("{SCORE_TITLE_PREFIX}{json}")
    }

    #[test]
    fn test_a_title_with_a_link_and_an_author_is_read() {
        let meta = score_meta_from_title(&title(r#"{"url":"https://musescore.com/user/123/scores/456","author":"Jane Composer"}"#))
            .unwrap();
        assert_eq!(meta, ScoreMeta { url: SCORE_URL.to_string(), author: Some("Jane Composer".to_string()) });
    }

    #[test]
    fn test_the_link_is_cleaned_like_a_score_link() {
        let meta = score_meta_from_title(&title(r#"{"url":"https://musescore.com/user/123/scores/456?x=1","author":null}"#))
            .unwrap();
        assert_eq!(meta.url, SCORE_URL);
    }

    #[test]
    fn test_a_missing_or_blank_author_becomes_none() {
        for json in [
            r#"{"url":"https://musescore.com/user/123/scores/456"}"#,
            r#"{"url":"https://musescore.com/user/123/scores/456","author":null}"#,
            r#"{"url":"https://musescore.com/user/123/scores/456","author":"   "}"#,
        ] {
            assert_eq!(score_meta_from_title(&title(json)).unwrap().author, None);
        }
    }

    #[test]
    fn test_the_author_is_trimmed_and_cut_to_the_limit() {
        let long = "x".repeat(MAX_AUTHOR_CHARS + 20);
        let json = format!(r#"{{"url":"{SCORE_URL}","author":"  {long}  "}}"#);
        let author = score_meta_from_title(&title(&json)).unwrap().author.unwrap();
        assert_eq!(author.chars().count(), MAX_AUTHOR_CHARS);
    }

    #[test]
    fn test_a_title_without_the_prefix_is_ignored() {
        assert_eq!(score_meta_from_title("Canon in D | MuseScore"), None);
    }

    #[test]
    fn test_bad_json_is_ignored() {
        assert_eq!(score_meta_from_title(&title("not json")), None);
        assert_eq!(score_meta_from_title(&title("")), None);
    }

    #[test]
    fn test_a_link_that_is_not_a_score_is_ignored() {
        assert_eq!(score_meta_from_title(&title(r#"{"url":"https://example.com/user/1/scores/2"}"#)), None);
        assert_eq!(score_meta_from_title(&title(r#"{"url":42}"#)), None);
        assert_eq!(score_meta_from_title(&title(r#"{"author":"x"}"#)), None);
    }
}

mod test_midi_file_name {
    use super::*;

    #[test]
    fn test_a_midi_name_is_kept() {
        assert_eq!(midi_file_name("Canon.mid").as_deref(), Some("Canon.mid"));
        assert_eq!(midi_file_name("Canon.MIDI").as_deref(), Some("Canon.MIDI"));
    }

    #[test]
    fn test_only_the_last_path_part_is_used() {
        assert_eq!(midi_file_name("C:\\Users\\me\\Canon.mid").as_deref(), Some("Canon.mid"));
        assert_eq!(midi_file_name("/tmp/../etc/Canon.mid").as_deref(), Some("Canon.mid"));
    }

    #[test]
    fn test_characters_windows_forbids_are_replaced() {
        assert_eq!(midi_file_name("a<b>c:d\"e|f?g*h.mid").as_deref(), Some("a_b_c_d_e_f_g_h.mid"));
    }

    #[test]
    fn test_control_characters_are_replaced() {
        assert_eq!(midi_file_name("a\u{0}b\nc.mid").as_deref(), Some("a_b_c.mid"));
    }

    #[test]
    fn test_other_file_types_are_refused() {
        assert_eq!(midi_file_name("score.pdf"), None);
        assert_eq!(midi_file_name("song.mp3"), None);
        assert_eq!(midi_file_name("midi"), None);
        assert_eq!(midi_file_name("song.mid.exe"), None);
    }

    #[test]
    fn test_an_empty_name_or_stem_is_refused() {
        assert_eq!(midi_file_name(""), None);
        assert_eq!(midi_file_name(".mid"), None);
        assert_eq!(midi_file_name("   .mid"), None);
        assert_eq!(midi_file_name("dir/"), None);
    }

    #[test]
    fn test_reserved_windows_device_names_are_refused() {
        assert_eq!(midi_file_name("CON.mid").as_deref(), Some("CON_.mid"));
        assert_eq!(midi_file_name("nul.mid").as_deref(), Some("nul_.mid"));
        assert_eq!(midi_file_name("COM1.mid").as_deref(), Some("COM1_.mid"));
        assert_eq!(midi_file_name("console.mid").as_deref(), Some("console.mid"));
    }

    #[test]
    fn test_leading_and_trailing_dots_and_spaces_are_trimmed_from_the_stem() {
        assert_eq!(midi_file_name("  ..Song.. .mid").as_deref(), Some("Song.mid"));
    }

    #[test]
    fn test_a_long_stem_is_cut_and_keeps_its_extension() {
        let name = format!("{}.mid", "a".repeat(MAX_FILE_NAME_CHARS + 30));
        let cleaned = midi_file_name(&name).unwrap();
        assert_eq!(cleaned.chars().count(), MAX_FILE_NAME_CHARS + ".mid".len());
        assert!(cleaned.ends_with(".mid"));
    }
}

mod test_unique_destination {
    use super::*;

    #[test]
    fn test_a_free_name_is_used_as_it_is() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(unique_destination(dir.path(), "Canon.mid"), dir.path().join("Canon.mid"));
    }

    #[test]
    fn test_a_taken_name_gets_the_next_number() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("Canon.mid"), b"a").unwrap();
        assert_eq!(unique_destination(dir.path(), "Canon.mid"), dir.path().join("Canon (2).mid"));
        std::fs::write(dir.path().join("Canon (2).mid"), b"b").unwrap();
        assert_eq!(unique_destination(dir.path(), "Canon.mid"), dir.path().join("Canon (3).mid"));
    }

    #[test]
    fn test_the_extension_keeps_its_case() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("Canon.MIDI"), b"a").unwrap();
        assert_eq!(unique_destination(dir.path(), "Canon.MIDI"), dir.path().join("Canon (2).MIDI"));
    }
}

mod test_decide_download {
    use super::*;

    #[test]
    fn test_a_midi_goes_into_the_midi_folder() {
        let dir = tempfile::tempdir().unwrap();
        let suggested = PathBuf::from("C:\\Users\\me\\Downloads\\Canon in D.mid");
        assert_eq!(decide_download(dir.path(), &suggested), Some(dir.path().join("Canon in D.mid")));
    }

    #[test]
    fn test_a_taken_name_is_not_overwritten() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("Canon.mid"), b"a").unwrap();
        assert_eq!(decide_download(dir.path(), Path::new("Canon.mid")), Some(dir.path().join("Canon (2).mid")));
    }

    #[test]
    fn test_other_files_are_refused() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(decide_download(dir.path(), Path::new("Canon.pdf")), None);
    }

    #[test]
    fn test_no_midi_folder_means_no_download() {
        assert_eq!(decide_download(Path::new(""), Path::new("Canon.mid")), None);
    }

    #[test]
    fn test_a_midi_folder_that_does_not_exist_means_no_download() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(decide_download(&dir.path().join("gone"), Path::new("Canon.mid")), None);
    }
}

mod test_origin_for_download {
    use super::*;

    fn meta(author: Option<&str>) -> ScoreMeta {
        ScoreMeta { url: SCORE_URL.to_string(), author: author.map(str::to_string) }
    }

    #[test]
    fn test_the_announced_meta_is_used_when_it_is_for_the_open_page() {
        let origin = origin_for_download(Some(&meta(Some("Jane"))), "https://musescore.com/user/123/scores/456?x=1").unwrap();
        assert_eq!(origin.url, SCORE_URL);
        assert_eq!(origin.author.as_deref(), Some("Jane"));
    }

    #[test]
    fn test_meta_from_another_score_is_not_used() {
        let origin = origin_for_download(Some(&meta(Some("Jane"))), "https://musescore.com/user/9/scores/10").unwrap();
        assert_eq!(origin.url, "https://musescore.com/user/9/scores/10");
        assert_eq!(origin.author, None);
    }

    #[test]
    fn test_with_no_meta_the_link_of_the_open_page_is_kept() {
        let origin = origin_for_download(None, SCORE_URL).unwrap();
        assert_eq!(origin.url, SCORE_URL);
        assert_eq!(origin.author, None);
    }

    #[test]
    fn test_a_download_from_a_page_that_is_not_a_score_has_no_origin() {
        assert_eq!(origin_for_download(Some(&meta(Some("Jane"))), "https://musescore.com/sheetmusic?text=a"), None);
        assert_eq!(origin_for_download(None, "https://example.com/"), None);
    }
}

mod test_init_script {
    use super::*;

    const USERSCRIPT: &str = "/* userscript body */ window.__ran = true;";

    #[test]
    fn test_it_contains_the_userscript_the_bridge_and_the_config() {
        let script = init_script(USERSCRIPT);
        assert!(script.contains(USERSCRIPT));
        assert!(script.contains(BRIDGE_SCRIPT.trim()));
        assert!(script.contains(&serde_json::to_string(SCORE_TITLE_PREFIX).unwrap()));
    }

    #[test]
    fn test_the_userscript_is_given_the_greasemonkey_object_it_expects() {
        let script = init_script(USERSCRIPT);
        for needle in ["registerMenuCommand", "openInTab", "addElement", "xmlHttpRequest", "info"] {
            assert!(script.contains(needle), "missing {needle}");
        }
    }

    #[test]
    fn test_the_userscript_waits_for_the_page_body() {
        let script = init_script(USERSCRIPT);
        assert!(script.contains("DOMContentLoaded"));
        assert!(script.contains("function runUserscript() {"));
        assert_eq!(script.matches("runUserscript()").count(), 2);
        assert!(script.contains("if (isMusescore) { runUserscript(); }"));
    }

    #[test]
    fn test_the_bridge_is_set_up_before_the_userscript_runs() {
        let script = init_script(USERSCRIPT);
        assert!(script.find(BRIDGE_SCRIPT.trim()).unwrap() < script.find(USERSCRIPT).unwrap());
    }

    #[test]
    fn test_the_userscript_only_runs_on_musescore_hosts() {
        let script = init_script(USERSCRIPT);
        assert!(script.contains("musescore.com"));
    }
}

mod test_download_tracker {
    use super::*;

    fn title(url: &str, author: &str) -> String {
        format!("{SCORE_TITLE_PREFIX}{}", serde_json::json!({ "url": url, "author": author }))
    }

    #[test]
    fn test_a_midi_download_from_an_announced_score_is_tracked_with_its_author() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        tracker.note_title(&title(SCORE_URL, "Jane"));
        let destination = tracker.request(dir.path(), SCORE_URL, Path::new("Canon.mid")).unwrap();
        assert_eq!(destination, dir.path().join("Canon.mid"));
        assert_eq!(
            tracker.finish(Some(&destination), true),
            DownloadOutcome::Added(
                destination.clone(),
                SongOrigin { url: SCORE_URL.to_string(), author: Some("Jane".to_string()) }
            )
        );
    }

    #[test]
    fn test_titles_that_are_not_announcements_change_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        tracker.note_title(&title(SCORE_URL, "Jane"));
        tracker.note_title("Canon in D | MuseScore");
        let destination = tracker.request(dir.path(), SCORE_URL, Path::new("Canon.mid")).unwrap();
        assert!(matches!(
            tracker.finish(Some(&destination), true),
            DownloadOutcome::Added(_, SongOrigin { author: Some(a), .. }) if a == "Jane"
        ));
    }

    #[test]
    fn test_a_newer_announcement_replaces_the_older_one() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        tracker.note_title(&title(SCORE_URL, "Jane"));
        tracker.note_title(&title("https://musescore.com/user/9/scores/10", "Sam"));
        let destination =
            tracker.request(dir.path(), "https://musescore.com/user/9/scores/10", Path::new("B.mid")).unwrap();
        assert!(matches!(
            tracker.finish(Some(&destination), true),
            DownloadOutcome::Added(_, SongOrigin { author: Some(a), .. }) if a == "Sam"
        ));
    }

    #[test]
    fn test_a_download_that_is_not_a_midi_is_refused_and_nothing_is_tracked() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        assert_eq!(tracker.request(dir.path(), SCORE_URL, Path::new("Canon.pdf")), None);
        assert_eq!(tracker.finish(Some(&dir.path().join("Canon.pdf")), true), DownloadOutcome::Unrelated);
    }

    #[test]
    fn test_a_download_from_a_page_that_is_not_a_score_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        assert_eq!(tracker.request(dir.path(), "https://musescore.com/sheetmusic", Path::new("A.mid")), None);
    }

    #[test]
    fn test_a_failed_download_is_dropped() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        let destination = tracker.request(dir.path(), SCORE_URL, Path::new("Canon.mid")).unwrap();
        assert_eq!(tracker.finish(Some(&destination), false), DownloadOutcome::Failed);
        assert_eq!(tracker.finish(Some(&destination), true), DownloadOutcome::Unrelated);
    }

    #[test]
    fn test_a_finish_for_another_path_is_not_taken_for_the_pending_one() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        tracker.request(dir.path(), SCORE_URL, Path::new("Canon.mid")).unwrap();
        assert_eq!(tracker.finish(Some(&dir.path().join("Other.mid")), true), DownloadOutcome::Failed);
    }

    #[test]
    fn test_a_finish_without_a_path_is_dropped() {
        let dir = tempfile::tempdir().unwrap();
        let mut tracker = DownloadTracker::default();
        tracker.request(dir.path(), SCORE_URL, Path::new("Canon.mid")).unwrap();
        assert_eq!(tracker.finish(None, true), DownloadOutcome::Failed);
    }

    #[test]
    fn test_no_midi_folder_means_no_tracking() {
        let mut tracker = DownloadTracker::default();
        assert_eq!(tracker.request(Path::new(""), SCORE_URL, Path::new("Canon.mid")), None);
    }

    #[test]
    fn test_a_finish_with_nothing_pending_is_ignored() {
        let mut tracker = DownloadTracker::default();
        assert_eq!(tracker.finish(Some(Path::new("x.mid")), true), DownloadOutcome::Unrelated);
    }
}

mod test_load_userscript {
    use super::*;
    use sha2::{Digest, Sha256};

    fn hex_of(bytes: &[u8]) -> String {
        Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
    }

    fn file_with(dir: &tempfile::TempDir, bytes: &[u8]) -> PathBuf {
        let path = dir.path().join("script.user.js");
        std::fs::write(&path, bytes).unwrap();
        path
    }

    #[test]
    fn test_a_file_matching_the_expected_hash_is_returned_as_text() {
        let dir = tempfile::tempdir().unwrap();
        let bytes = b"// ==UserScript==\nconsole.log(1);\n";
        let path = file_with(&dir, bytes);
        assert_eq!(load_userscript(&path, &hex_of(bytes)).unwrap(), String::from_utf8_lossy(bytes));
    }

    #[test]
    fn test_the_expected_hash_may_be_written_in_upper_case() {
        let dir = tempfile::tempdir().unwrap();
        let bytes = b"abc";
        let path = file_with(&dir, bytes);
        assert!(load_userscript(&path, &hex_of(bytes).to_uppercase()).is_ok());
    }

    #[test]
    fn test_a_changed_file_is_refused_with_the_modified_message() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, b"tampered");
        assert_eq!(load_userscript(&path, &hex_of(b"original")), Err(MODIFIED_SCRIPT_MESSAGE.to_string()));
    }

    #[test]
    fn test_a_single_extra_byte_is_enough_to_refuse_it() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, b"abc\n");
        assert_eq!(load_userscript(&path, &hex_of(b"abc")), Err(MODIFIED_SCRIPT_MESSAGE.to_string()));
    }

    #[test]
    fn test_a_missing_file_is_refused_with_the_missing_message() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            load_userscript(&dir.path().join("nope.js"), &hex_of(b"x")),
            Err(MISSING_SCRIPT_MESSAGE.to_string())
        );
    }

    #[test]
    fn test_an_empty_file_is_refused_when_the_hash_is_not_the_empty_hash() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, b"");
        assert_eq!(load_userscript(&path, &hex_of(b"x")), Err(MODIFIED_SCRIPT_MESSAGE.to_string()));
    }

    #[test]
    fn test_bytes_that_are_not_text_are_refused_even_when_the_hash_matches() {
        let dir = tempfile::tempdir().unwrap();
        let bytes = [0xff, 0xfe, 0xfd];
        let path = file_with(&dir, &bytes);
        assert_eq!(load_userscript(&path, &hex_of(&bytes)), Err(MODIFIED_SCRIPT_MESSAGE.to_string()));
    }

    #[test]
    fn test_the_messages_tell_the_two_problems_apart() {
        assert_ne!(MISSING_SCRIPT_MESSAGE, MODIFIED_SCRIPT_MESSAGE);
        assert!(MODIFIED_SCRIPT_MESSAGE.contains("does not match"));
    }

    #[test]
    fn test_the_recorded_hash_is_a_lower_case_sha256_in_hex() {
        assert_eq!(USERSCRIPT_SHA256.len(), 64);
        assert!(USERSCRIPT_SHA256.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()));
    }

    #[test]
    fn test_the_bundled_script_matches_the_recorded_hash() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join(USERSCRIPT_RESOURCE);
        assert!(load_userscript(&path, USERSCRIPT_SHA256).is_ok());
    }
}
