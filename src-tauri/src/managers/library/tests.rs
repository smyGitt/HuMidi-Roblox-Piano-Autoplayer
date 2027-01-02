use super::*;
use serde_json::json;

fn library() -> Library {
    Library::open_in_memory().unwrap()
}

fn is_guid(s: &str) -> bool {
    let parts: Vec<&str> = s.split('-').collect();
    let lengths: Vec<usize> = parts.iter().map(|p| p.len()).collect();
    lengths == [8, 4, 4, 4, 12]
        && s.chars().all(|c| c == '-' || c.is_ascii_hexdigit())
        && parts[2].starts_with('4')
        && matches!(parts[3].chars().next(), Some('8' | '9' | 'a' | 'b'))
}

fn write_midi(dir: &Path, name: &str, bytes: &[u8]) -> String {
    let path = dir.join(name);
    std::fs::write(&path, bytes).unwrap();
    path.to_string_lossy().to_string()
}

fn save_data(midi_file: &str, source_name: &str, save_id: Option<&str>) -> Value {
    let mut metadata = json!({
        "source_midi_filename": source_name,
        "playback_settings": { "midi_file": midi_file },
    });
    if let Some(id) = save_id {
        metadata["save_id"] = json!(id);
    }
    json!({ "metadata": metadata, "compiled_events": [] })
}

mod test_guid_and_hash {
    use super::*;

    #[test]
    fn test_new_guid_is_a_version_four_guid() {
        for _ in 0..50 {
            assert!(is_guid(&new_guid()));
        }
    }

    #[test]
    fn test_new_guid_is_unique() {
        let ids: std::collections::HashSet<String> = (0..200).map(|_| new_guid()).collect();
        assert_eq!(ids.len(), 200);
    }

    #[test]
    fn test_is_guid_accepts_a_guid_and_rejects_other_text() {
        assert!(is_guid_text(&new_guid()));
        assert!(!is_guid_text("0123456789abcdef0123456789abcdef"));
        assert!(!is_guid_text(""));
        assert!(!is_guid_text("zzzzzzzz-zzzz-4zzz-8zzz-zzzzzzzzzzzz"));
    }

    #[test]
    fn test_hash_bytes_is_sha256_hex() {
        assert_eq!(
            hash_bytes(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn test_hash_bytes_differs_for_different_input() {
        assert_ne!(hash_bytes(b"a"), hash_bytes(b"b"));
        assert_eq!(hash_bytes(b""), hash_bytes(b""));
    }
}

mod test_open {
    use super::*;

    #[test]
    fn test_open_creates_the_database_file_and_reopens_with_data() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        let song_id = {
            let lib = Library::open(&path).unwrap();
            lib.song_for_hash("h1", "Song").unwrap()
        };
        assert!(path.exists());
        let lib = Library::open(&path).unwrap();
        assert_eq!(lib.song_for_hash("h1", "Other name").unwrap(), song_id);
    }

    #[test]
    fn test_open_fails_with_an_error_when_the_path_is_a_directory() {
        let dir = tempfile::tempdir().unwrap();
        assert!(Library::open(dir.path()).is_err());
    }

    #[test]
    fn test_foreign_keys_are_enforced() {
        let lib = library();
        let err = lib.upsert_save(&new_guid(), &new_guid(), "a.json").unwrap_err();
        assert!(!err.is_empty());
    }
}

mod test_songs {
    use super::*;

    #[test]
    fn test_same_hash_gives_the_same_song_guid() {
        let lib = library();
        let a = lib.song_for_hash("hash", "Song").unwrap();
        let b = lib.song_for_hash("hash", "Renamed").unwrap();
        assert!(is_guid(&a));
        assert_eq!(a, b);
    }

    #[test]
    fn test_different_hash_gives_a_different_song() {
        let lib = library();
        assert_ne!(
            lib.song_for_hash("h1", "Song").unwrap(),
            lib.song_for_hash("h2", "Song").unwrap()
        );
    }

    #[test]
    fn test_song_without_a_hash_is_found_by_name() {
        let lib = library();
        let a = lib.song_for_name("Missing.mid").unwrap();
        let b = lib.song_for_name("Missing.mid").unwrap();
        let c = lib.song_for_name("Other.mid").unwrap();
        assert_eq!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn test_name_lookup_does_not_return_a_hashed_song_with_the_same_name() {
        let lib = library();
        let hashed = lib.song_for_hash("h", "Same.mid").unwrap();
        assert_ne!(lib.song_for_name("Same.mid").unwrap(), hashed);
    }

    #[test]
    fn test_song_row_holds_the_name_and_no_thumbnail_by_default() {
        let lib = library();
        let id = lib.song_for_hash("h", "Name.mid").unwrap();
        let song = lib.song(&id).unwrap().unwrap();
        assert_eq!(song.name, "Name.mid");
        assert_eq!(song.content_hash.as_deref(), Some("h"));
        assert_eq!(song.thumbnail_path, None);
    }

    #[test]
    fn test_unknown_song_is_none() {
        assert!(library().song("nope").unwrap().is_none());
    }

    #[test]
    fn test_song_thumbnail_can_be_set_and_cleared() {
        let lib = library();
        let id = lib.song_for_hash("h", "n").unwrap();
        lib.set_song_thumbnail(&id, Some("thumbs/a.png")).unwrap();
        assert_eq!(
            lib.song(&id).unwrap().unwrap().thumbnail_path.as_deref(),
            Some("thumbs/a.png")
        );
        lib.set_song_thumbnail(&id, None).unwrap();
        assert_eq!(lib.song(&id).unwrap().unwrap().thumbnail_path, None);
    }

    #[test]
    fn test_setting_a_thumbnail_on_an_unknown_song_is_an_error() {
        assert!(library().set_song_thumbnail("nope", Some("x")).is_err());
    }
}

mod test_saves {
    use super::*;

    fn song_and_lib() -> (Library, String) {
        let lib = library();
        let song = lib.song_for_hash("h", "Song.mid").unwrap();
        (lib, song)
    }

    #[test]
    fn test_two_saves_of_the_same_song_share_the_song_id_and_have_their_own_save_id() {
        let (lib, song) = song_and_lib();
        let a = new_guid();
        let b = new_guid();
        lib.upsert_save(&a, &song, "/s/a.json").unwrap();
        lib.upsert_save(&b, &song, "/s/b.json").unwrap();
        let rows = lib.saves_for_song(&song).unwrap();
        assert_eq!(rows.len(), 2);
        assert!(rows.iter().all(|r| r.song_id == song));
        assert_ne!(rows[0].save_id, rows[1].save_id);
    }

    #[test]
    fn test_save_lookup_by_id_and_by_path() {
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, "/s/a.json").unwrap();
        assert_eq!(lib.save(&id).unwrap().unwrap().path, "/s/a.json");
        assert_eq!(
            lib.save_id_for_path("/s/a.json").unwrap().as_deref(),
            Some(id.as_str())
        );
        assert!(lib.save("other").unwrap().is_none());
        assert!(lib.save_id_for_path("/s/none.json").unwrap().is_none());
    }

    #[test]
    fn test_upserting_the_same_id_updates_its_path() {
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, "/s/a.json").unwrap();
        lib.upsert_save(&id, &song, "/s/b.json").unwrap();
        assert_eq!(lib.save(&id).unwrap().unwrap().path, "/s/b.json");
        assert_eq!(lib.saves_for_song(&song).unwrap().len(), 1);
    }

    #[test]
    fn test_a_new_id_at_an_existing_path_replaces_the_old_row() {
        let (lib, song) = song_and_lib();
        let old = new_guid();
        let new = new_guid();
        lib.upsert_save(&old, &song, "/s/a.json").unwrap();
        lib.upsert_save(&new, &song, "/s/a.json").unwrap();
        assert!(lib.save(&old).unwrap().is_none());
        assert_eq!(
            lib.save_id_for_path("/s/a.json").unwrap().as_deref(),
            Some(new.as_str())
        );
        assert_eq!(lib.saves_for_song(&song).unwrap().len(), 1);
    }

    #[test]
    fn test_move_save_keeps_the_id_and_changes_the_path() {
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, "/s/a.json").unwrap();
        lib.move_save("/s/a.json", "/s/renamed.json").unwrap();
        assert_eq!(lib.save(&id).unwrap().unwrap().path, "/s/renamed.json");
        assert!(lib.save_id_for_path("/s/a.json").unwrap().is_none());
    }

    #[test]
    fn test_move_of_an_unregistered_path_does_nothing() {
        let (lib, _) = song_and_lib();
        assert!(lib.move_save("/s/none.json", "/s/x.json").is_ok());
        assert!(lib.save_id_for_path("/s/x.json").unwrap().is_none());
    }

    #[test]
    fn test_remove_save_by_path_deletes_only_that_row() {
        let (lib, song) = song_and_lib();
        let a = new_guid();
        let b = new_guid();
        lib.upsert_save(&a, &song, "/s/a.json").unwrap();
        lib.upsert_save(&b, &song, "/s/b.json").unwrap();
        lib.remove_save_by_path("/s/a.json").unwrap();
        assert!(lib.save(&a).unwrap().is_none());
        assert!(lib.save(&b).unwrap().is_some());
        assert!(lib.song(&song).unwrap().is_some());
    }

    #[test]
    fn test_save_thumbnail_can_be_set_and_cleared() {
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, "/s/a.json").unwrap();
        assert_eq!(lib.save(&id).unwrap().unwrap().thumbnail_path, None);
        lib.set_save_thumbnail(&id, Some("t.png")).unwrap();
        assert_eq!(
            lib.save(&id).unwrap().unwrap().thumbnail_path.as_deref(),
            Some("t.png")
        );
        lib.set_save_thumbnail(&id, None).unwrap();
        assert_eq!(lib.save(&id).unwrap().unwrap().thumbnail_path, None);
    }

    #[test]
    fn test_setting_a_thumbnail_on_an_unknown_save_is_an_error() {
        assert!(library().set_save_thumbnail("nope", Some("x")).is_err());
    }

    #[test]
    fn test_a_thumbnail_survives_a_move_and_a_reupsert_of_the_same_id() {
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, "/s/a.json").unwrap();
        lib.set_save_thumbnail(&id, Some("t.png")).unwrap();
        lib.move_save("/s/a.json", "/s/b.json").unwrap();
        lib.upsert_save(&id, &song, "/s/b.json").unwrap();
        assert_eq!(
            lib.save(&id).unwrap().unwrap().thumbnail_path.as_deref(),
            Some("t.png")
        );
    }

    #[test]
    fn test_remove_missing_in_dir_drops_rows_not_in_the_keep_list_and_leaves_other_dirs() {
        let dir = tempfile::tempdir().unwrap();
        let other = tempfile::tempdir().unwrap();
        let (lib, song) = song_and_lib();
        let keep_path = dir.path().join("keep.json").to_string_lossy().to_string();
        let gone_path = dir.path().join("gone.json").to_string_lossy().to_string();
        let elsewhere_path = other.path().join("x.json").to_string_lossy().to_string();
        let keep = new_guid();
        let gone = new_guid();
        let elsewhere = new_guid();
        lib.upsert_save(&keep, &song, &keep_path).unwrap();
        lib.upsert_save(&gone, &song, &gone_path).unwrap();
        lib.upsert_save(&elsewhere, &song, &elsewhere_path).unwrap();
        let kept: HashSet<String> = [keep_path].into();
        lib.remove_missing_in_dir(dir.path(), &kept).unwrap();
        assert!(lib.save(&keep).unwrap().is_some());
        assert!(lib.save(&gone).unwrap().is_none());
        assert!(lib.save(&elsewhere).unwrap().is_some());
    }

    #[test]
    fn test_remove_missing_in_dir_does_not_touch_a_sibling_dir_with_the_same_prefix() {
        let root = tempfile::tempdir().unwrap();
        let saves = root.path().join("saves");
        let sibling = root.path().join("saves2");
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, &sibling.join("a.json").to_string_lossy())
            .unwrap();
        lib.remove_missing_in_dir(&saves, &HashSet::new()).unwrap();
        assert!(lib.save(&id).unwrap().is_some());
    }

    #[test]
    fn test_remove_missing_in_dir_treats_like_wildcards_in_the_dir_name_literally() {
        let root = tempfile::tempdir().unwrap();
        let percent = root.path().join("100%_saves");
        let plain = root.path().join("100xxsaves");
        let (lib, song) = song_and_lib();
        let id = new_guid();
        lib.upsert_save(&id, &song, &plain.join("a.json").to_string_lossy())
            .unwrap();
        lib.remove_missing_in_dir(&percent, &HashSet::new()).unwrap();
        assert!(lib.save(&id).unwrap().is_some());
    }
}

mod test_index_save {
    use super::*;

    #[test]
    fn test_a_save_with_a_guid_keeps_that_id() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"midi-one");
        let lib = library();
        let id = new_guid();
        let ids = lib
            .index_save(&dir.path().join("a.json"), &save_data(&midi, "a.mid", Some(&id)))
            .unwrap();
        assert_eq!(ids.save_id, id);
        assert!(is_guid(&ids.song_id));
    }

    #[test]
    fn test_a_save_without_an_id_gets_a_new_guid_and_it_is_stable_across_scans() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"midi-one");
        let lib = library();
        let data = save_data(&midi, "a.mid", None);
        let path = dir.path().join("old.json");
        let first = lib.index_save(&path, &data).unwrap();
        let second = lib.index_save(&path, &data).unwrap();
        assert!(is_guid(&first.save_id));
        assert_eq!(first, second);
    }

    #[test]
    fn test_an_old_style_non_guid_id_is_replaced_by_a_guid() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"x");
        let lib = library();
        let ids = lib
            .index_save(
                &dir.path().join("a.json"),
                &save_data(&midi, "a.mid", Some("0123456789abcdef0123456789abcdef")),
            )
            .unwrap();
        assert!(is_guid(&ids.save_id));
    }

    #[test]
    fn test_saves_of_the_same_midi_content_share_a_song_even_with_different_file_names() {
        let dir = tempfile::tempdir().unwrap();
        let one = write_midi(dir.path(), "one.mid", b"same bytes");
        let two = write_midi(dir.path(), "renamed copy.mid", b"same bytes");
        let lib = library();
        let a = lib
            .index_save(&dir.path().join("a.json"), &save_data(&one, "one.mid", Some(&new_guid())))
            .unwrap();
        let b = lib
            .index_save(&dir.path().join("b.json"), &save_data(&two, "two.mid", Some(&new_guid())))
            .unwrap();
        assert_eq!(a.song_id, b.song_id);
        assert_ne!(a.save_id, b.save_id);
    }

    #[test]
    fn test_different_midi_content_is_a_different_song() {
        let dir = tempfile::tempdir().unwrap();
        let one = write_midi(dir.path(), "one.mid", b"first");
        let two = write_midi(dir.path(), "two.mid", b"second");
        let lib = library();
        let a = lib
            .index_save(&dir.path().join("a.json"), &save_data(&one, "x.mid", Some(&new_guid())))
            .unwrap();
        let b = lib
            .index_save(&dir.path().join("b.json"), &save_data(&two, "x.mid", Some(&new_guid())))
            .unwrap();
        assert_ne!(a.song_id, b.song_id);
    }

    #[test]
    fn test_a_missing_midi_file_falls_back_to_the_source_name() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        let gone = dir.path().join("moved.mid").to_string_lossy().to_string();
        let a = lib
            .index_save(&dir.path().join("a.json"), &save_data(&gone, "Song.mid", Some(&new_guid())))
            .unwrap();
        let b = lib
            .index_save(&dir.path().join("b.json"), &save_data("", "Song.mid", Some(&new_guid())))
            .unwrap();
        let c = lib
            .index_save(&dir.path().join("c.json"), &save_data(&gone, "Other.mid", Some(&new_guid())))
            .unwrap();
        assert_eq!(a.song_id, b.song_id);
        assert_ne!(a.song_id, c.song_id);
    }

    #[test]
    fn test_a_save_with_no_metadata_source_name_still_indexes() {
        let lib = library();
        let data = json!({ "metadata": { "playback_settings": {} }, "compiled_events": [] });
        let ids = lib.index_save(Path::new("/s/a.json"), &data).unwrap();
        assert!(is_guid(&ids.song_id));
    }

    #[test]
    fn test_a_registered_save_is_not_rehashed_when_the_midi_changes_later() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"original");
        let lib = library();
        let id = new_guid();
        let path = dir.path().join("a.json");
        let data = save_data(&midi, "a.mid", Some(&id));
        let first = lib.index_save(&path, &data).unwrap();
        std::fs::write(&midi, b"edited afterwards").unwrap();
        assert_eq!(lib.index_save(&path, &data).unwrap(), first);
    }

    #[test]
    fn test_overwriting_a_save_replaces_the_row_at_that_path_with_the_new_id() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"x");
        let lib = library();
        let path = dir.path().join("a.json");
        let first = lib
            .index_save(&path, &save_data(&midi, "a.mid", Some(&new_guid())))
            .unwrap();
        let second = lib
            .index_save(&path, &save_data(&midi, "a.mid", Some(&new_guid())))
            .unwrap();
        assert_ne!(first.save_id, second.save_id);
        assert!(lib.save(&first.save_id).unwrap().is_none());
        assert_eq!(first.song_id, second.song_id);
        assert_eq!(lib.saves_for_song(&first.song_id).unwrap().len(), 1);
    }

    #[test]
    fn test_a_renamed_file_keeps_its_id_when_the_old_path_is_gone() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"x");
        let lib = library();
        let id = new_guid();
        let data = save_data(&midi, "a.mid", Some(&id));
        lib.index_save(&dir.path().join("old.json"), &data).unwrap();
        let ids = lib.index_save(&dir.path().join("new.json"), &data).unwrap();
        assert_eq!(ids.save_id, id);
        assert_eq!(
            lib.save(&id).unwrap().unwrap().path,
            dir.path().join("new.json").to_string_lossy()
        );
    }

    #[test]
    fn test_a_copied_file_with_the_same_id_gets_its_own_new_id() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"x");
        let lib = library();
        let id = new_guid();
        let data = save_data(&midi, "a.mid", Some(&id));
        let original = dir.path().join("a.json");
        std::fs::write(&original, "{}").unwrap();
        let first = lib.index_save(&original, &data).unwrap();
        let copy = lib.index_save(&dir.path().join("copy.json"), &data).unwrap();
        assert_eq!(first.save_id, id);
        assert_ne!(copy.save_id, id);
        assert_eq!(first.song_id, copy.song_id);
        assert_eq!(lib.saves_for_song(&first.song_id).unwrap().len(), 2);
    }

    #[test]
    fn test_index_file_reads_and_indexes_a_save_from_disk() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"x");
        let id = new_guid();
        let path = dir.path().join("a.json");
        std::fs::write(&path, save_data(&midi, "a.mid", Some(&id)).to_string()).unwrap();
        let ids = library().index_file(&path).unwrap();
        assert_eq!(ids.save_id, id);
    }

    #[test]
    fn test_index_file_fails_for_a_missing_or_invalid_file() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        assert!(lib.index_file(&dir.path().join("none.json")).is_err());
        let bad = dir.path().join("bad.json");
        std::fs::write(&bad, "not json").unwrap();
        assert!(lib.index_file(&bad).is_err());
    }
}

mod test_concurrency {
    use super::*;
    use std::sync::{Arc, Barrier};

    const THREADS: usize = 8;
    const ROUNDS: usize = 20;

    #[test]
    fn test_connections_racing_on_one_hash_all_get_the_same_song_id() {
        for round in 0..ROUNDS {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join("library.db");
            Library::open(&path).unwrap();
            let barrier = Arc::new(Barrier::new(THREADS));
            let handles: Vec<_> = (0..THREADS)
                .map(|_| {
                    let path = path.clone();
                    let barrier = barrier.clone();
                    std::thread::spawn(move || {
                        let lib = Library::open(&path).unwrap();
                        barrier.wait();
                        lib.song_for_hash(&format!("hash-{round}"), "Song").unwrap()
                    })
                })
                .collect();
            let ids: HashSet<String> = handles.into_iter().map(|h| h.join().unwrap()).collect();
            assert_eq!(ids.len(), 1, "round {round} produced {ids:?}");
        }
    }

    #[test]
    fn test_connections_racing_on_one_name_all_get_the_same_song_id() {
        for round in 0..ROUNDS {
            let dir = tempfile::tempdir().unwrap();
            let path = dir.path().join("library.db");
            Library::open(&path).unwrap();
            let barrier = Arc::new(Barrier::new(THREADS));
            let handles: Vec<_> = (0..THREADS)
                .map(|_| {
                    let path = path.clone();
                    let barrier = barrier.clone();
                    std::thread::spawn(move || {
                        let lib = Library::open(&path).unwrap();
                        barrier.wait();
                        lib.song_for_name(&format!("name-{round}")).unwrap()
                    })
                })
                .collect();
            let ids: HashSet<String> = handles.into_iter().map(|h| h.join().unwrap()).collect();
            assert_eq!(ids.len(), 1, "round {round} produced {ids:?}");
        }
    }

    #[test]
    fn test_saves_written_from_many_connections_are_all_kept() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        let song = Library::open(&path).unwrap().song_for_hash("h", "Song").unwrap();
        let handles: Vec<_> = (0..THREADS)
            .map(|i| {
                let path = path.clone();
                let song = song.clone();
                std::thread::spawn(move || {
                    let lib = Library::open(&path).unwrap();
                    lib.upsert_save(&new_guid(), &song, &format!("/s/{i}.json")).unwrap();
                })
            })
            .collect();
        for h in handles {
            h.join().unwrap();
        }
        assert_eq!(Library::open(&path).unwrap().saves_for_song(&song).unwrap().len(), THREADS);
    }
}

mod test_song_for_midi_file {
    use super::*;

    #[test]
    fn test_the_same_bytes_under_two_names_are_one_song() {
        let dir = tempfile::tempdir().unwrap();
        let a = write_midi(dir.path(), "a.mid", b"bytes");
        let b = write_midi(dir.path(), "b.mid", b"bytes");
        let lib = library();
        assert_eq!(
            lib.song_for_midi_file(Path::new(&a)).unwrap(),
            lib.song_for_midi_file(Path::new(&b)).unwrap()
        );
    }

    #[test]
    fn test_it_is_the_same_song_a_save_of_that_midi_is_indexed_under() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"bytes");
        let lib = library();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&midi, "a.mid", Some(&new_guid()))).unwrap();
        assert_eq!(lib.song_for_midi_file(Path::new(&midi)).unwrap(), ids.song_id);
    }

    #[test]
    fn test_different_bytes_are_a_different_song() {
        let dir = tempfile::tempdir().unwrap();
        let a = write_midi(dir.path(), "a.mid", b"one");
        let b = write_midi(dir.path(), "b.mid", b"two");
        let lib = library();
        assert_ne!(
            lib.song_for_midi_file(Path::new(&a)).unwrap(),
            lib.song_for_midi_file(Path::new(&b)).unwrap()
        );
    }

    #[test]
    fn test_a_missing_file_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        assert!(library().song_for_midi_file(&dir.path().join("none.mid")).is_err());
    }

    #[test]
    fn test_the_song_is_named_after_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let a = write_midi(dir.path(), "My Song.mid", b"bytes");
        let lib = library();
        let id = lib.song_for_midi_file(Path::new(&a)).unwrap();
        assert_eq!(lib.song(&id).unwrap().unwrap().name, "My Song.mid");
    }
}

mod test_song_folders {
    use super::*;

    #[test]
    fn test_an_empty_song_has_a_guid_the_given_name_and_no_midi() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        assert!(is_guid(&id));
        assert_eq!(
            lib.list_songs().unwrap(),
            vec![SongEntry {
                song_id: id.clone(),
                name: "New folder".to_string(),
                midi_path: None,
                source: SOURCE_MIDI.to_string(),
                origin: None,
            }]
        );
        assert_eq!(lib.song_midi_path(&id).unwrap(), None);
    }

    #[test]
    fn test_empty_songs_get_distinct_ids_and_unique_names() {
        let lib = library();
        let a = lib.create_empty_song("New folder").unwrap();
        let b = lib.create_empty_song("New folder").unwrap();
        let c = lib.create_empty_song("New folder").unwrap();
        assert_eq!(HashSet::from([a.clone(), b.clone(), c.clone()]).len(), 3);
        let names: Vec<String> = [&a, &b, &c].iter().map(|id| lib.song(id).unwrap().unwrap().name).collect();
        assert_eq!(names, ["New folder", "New folder 2", "New folder 3"]);
    }

    #[test]
    fn test_setting_a_midi_stores_its_path_and_names_the_song_after_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&id, &midi).unwrap();
        assert_eq!(lib.song_midi_path(&id).unwrap(), Some(midi));
        assert_eq!(lib.song(&id).unwrap().unwrap().name, "Etude");
    }

    #[test]
    fn test_the_song_name_drops_only_a_trailing_midi_extension() {
        assert_eq!(song_name_from_midi_file_name("Song.mid"), "Song");
        assert_eq!(song_name_from_midi_file_name("Song.MID"), "Song");
        assert_eq!(song_name_from_midi_file_name("v1.2 remix.midi"), "v1.2 remix");
        assert_eq!(song_name_from_midi_file_name("  Spaced .mid"), "Spaced");
        assert_eq!(song_name_from_midi_file_name(".mid"), ".mid");
        assert_eq!(song_name_from_midi_file_name("Song.mid.bak"), "Song.mid.bak");
    }

    #[test]
    fn test_replacing_the_midi_changes_the_path_and_keeps_the_song_id_and_its_saves() {
        let dir = tempfile::tempdir().unwrap();
        let first = write_midi(dir.path(), "One.mid", b"one");
        let second = write_midi(dir.path(), "Two.mid", b"two");
        let lib = library();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&first, "One.mid", Some(&new_guid()))).unwrap();
        lib.set_song_midi(&ids.song_id, &second).unwrap();
        assert_eq!(lib.song_midi_path(&ids.song_id).unwrap(), Some(second));
        assert_eq!(lib.saves_for_song(&ids.song_id).unwrap().len(), 1);
        assert_eq!(lib.song(&ids.song_id).unwrap().unwrap().name, "Two");
    }

    #[test]
    fn test_a_midi_name_already_used_by_another_song_keeps_the_old_name_without_failing() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Same.mid", b"x");
        let lib = library();
        let a = lib.create_empty_song("Same").unwrap();
        let b = lib.create_empty_song("Other").unwrap();
        lib.set_song_midi(&b, &midi).unwrap();
        assert_eq!(lib.song_midi_path(&b).unwrap(), Some(midi));
        assert_eq!(lib.song(&b).unwrap().unwrap().name, "Other");
        assert_eq!(lib.song(&a).unwrap().unwrap().name, "Same");
    }

    #[test]
    fn test_a_save_of_a_folders_midi_goes_into_that_folder_and_makes_no_new_one() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&midi, "Etude.mid", Some(&new_guid()))).unwrap();
        assert_eq!(ids.song_id, folder);
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 1);
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_a_second_save_of_the_same_midi_goes_into_the_same_folder() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        lib.index_save(&dir.path().join("a.json"), &save_data(&midi, "Etude.mid", Some(&new_guid()))).unwrap();
        let second = lib.index_save(&dir.path().join("b.json"), &save_data(&midi, "Etude.mid", Some(&new_guid()))).unwrap();
        assert_eq!(second.song_id, folder);
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 2);
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_a_save_of_a_different_midi_does_not_go_into_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let other = write_midi(dir.path(), "Other.mid", b"other bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&other, "Other.mid", Some(&new_guid()))).unwrap();
        assert_ne!(ids.song_id, folder);
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 0);
        assert_eq!(lib.list_songs().unwrap().len(), 2);
    }

    #[test]
    fn test_a_same_named_midi_in_another_place_does_not_go_into_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let elsewhere = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let twin = write_midi(elsewhere.path(), "Etude.mid", b"different bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&twin, "Etude.mid", Some(&new_guid()))).unwrap();
        assert_ne!(ids.song_id, folder);
    }

    #[test]
    fn test_with_two_folders_for_different_midis_each_save_goes_to_its_own() {
        let dir = tempfile::tempdir().unwrap();
        let a = write_midi(dir.path(), "A.mid", b"a bytes");
        let b = write_midi(dir.path(), "B.mid", b"b bytes");
        let lib = library();
        let folder_a = lib.create_empty_song("New folder").unwrap();
        let folder_b = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder_a, &a).unwrap();
        lib.set_song_midi(&folder_b, &b).unwrap();
        let save_b = lib.index_save(&dir.path().join("b.json"), &save_data(&b, "B.mid", Some(&new_guid()))).unwrap();
        let save_a = lib.index_save(&dir.path().join("a.json"), &save_data(&a, "A.mid", Some(&new_guid()))).unwrap();
        assert_eq!(save_a.song_id, folder_a);
        assert_eq!(save_b.song_id, folder_b);
    }

    fn hashed_song_with_path(lib: &Library, hash: &str, midi: &str) -> String {
        let id = lib.song_for_hash(hash, "Etude.mid").unwrap();
        lib.set_song_midi(&id, midi).unwrap();
        id
    }

    #[test]
    fn test_listing_hides_songs_with_a_hash_and_no_saves_but_keeps_empty_folders() {
        let lib = library();
        let empty_folder = lib.create_empty_song("New folder").unwrap();
        lib.song_for_hash("made-by-loading-a-midi", "Loaded.mid").unwrap();
        let listed: Vec<String> = lib.list_songs().unwrap().into_iter().map(|s| s.song_id).collect();
        assert_eq!(listed, vec![empty_folder]);
    }

    #[test]
    fn test_listing_keeps_a_song_with_a_hash_once_it_has_a_save() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"bytes");
        let lib = library();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&midi, "a.mid", Some(&new_guid()))).unwrap();
        let listed: Vec<String> = lib.list_songs().unwrap().into_iter().map(|s| s.song_id).collect();
        assert_eq!(listed, vec![ids.song_id]);
    }

    #[test]
    fn test_merging_moves_the_saves_of_a_hashed_song_into_the_folder_with_the_same_path() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.conn.execute("UPDATE songs SET midi_path = ?2 WHERE song_id = ?1", params![folder, midi]).unwrap();
        lib.merge_folder_duplicates().unwrap();
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 1);
        assert!(lib.song(&hashed).unwrap().is_none());
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_merging_keeps_the_folders_thumbnail_and_otherwise_takes_the_duplicates() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        lib.set_song_thumbnail(&hashed, Some("dup.png")).unwrap();
        let with_own = lib.create_empty_song("Own").unwrap();
        lib.conn.execute("UPDATE songs SET midi_path = ?2 WHERE song_id = ?1", params![with_own, midi]).unwrap();
        lib.set_song_thumbnail(&with_own, Some("own.png")).unwrap();
        lib.merge_folder_duplicates().unwrap();
        assert_eq!(lib.song(&with_own).unwrap().unwrap().thumbnail_path, Some("own.png".to_string()));

        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        lib.set_song_thumbnail(&hashed, Some("dup.png")).unwrap();
        let bare = lib.create_empty_song("Bare").unwrap();
        lib.conn.execute("UPDATE songs SET midi_path = ?2 WHERE song_id = ?1", params![bare, midi]).unwrap();
        lib.merge_folder_duplicates().unwrap();
        assert_eq!(lib.song(&bare).unwrap().unwrap().thumbnail_path, Some("dup.png".to_string()));
    }

    #[test]
    fn test_merging_leaves_a_hashed_song_with_a_different_path_alone() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let other = write_midi(dir.path(), "Other.mid", b"other");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &other);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        lib.merge_folder_duplicates().unwrap();
        assert!(lib.song(&hashed).unwrap().is_some());
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 0);
    }

    #[test]
    fn test_a_new_save_lands_in_the_folder_together_with_the_old_saves_of_the_duplicate() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, &hash_bytes(b"bytes"), &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.conn.execute("UPDATE songs SET midi_path = ?2 WHERE song_id = ?1", params![folder, midi]).unwrap();
        let ids = lib.index_save(&dir.path().join("new.json"), &save_data(&midi, "Etude.mid", Some(&new_guid()))).unwrap();
        assert_eq!(ids.song_id, folder);
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 2);
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_choosing_a_midi_for_a_folder_merges_a_song_already_holding_saves_for_that_path() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 1);
        assert!(lib.song(&hashed).unwrap().is_none());
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_opening_a_library_merges_the_duplicates_it_already_holds() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("library.db");
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let folder;
        {
            let lib = Library::open(&db).unwrap();
            let hashed = hashed_song_with_path(&lib, "h1", &midi);
            lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
            folder = lib.create_empty_song("New folder").unwrap();
            lib.conn.execute("UPDATE songs SET midi_path = ?2 WHERE song_id = ?1", params![folder, midi]).unwrap();
        }
        let reopened = Library::open(&db).unwrap();
        assert_eq!(reopened.saves_for_song(&folder).unwrap().len(), 1);
        assert_eq!(reopened.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_deleting_an_empty_folder_removes_it_and_leaves_the_others() {
        let lib = library();
        let gone = lib.create_empty_song("Gone").unwrap();
        let kept = lib.create_empty_song("Kept").unwrap();
        lib.delete_song(&gone).unwrap();
        assert!(lib.song(&gone).unwrap().is_none());
        let listed: Vec<String> = lib.list_songs().unwrap().into_iter().map(|s| s.song_id).collect();
        assert_eq!(listed, vec![kept]);
    }

    #[test]
    fn test_deleting_returns_the_thumbnail_path_so_the_file_can_be_removed() {
        let lib = library();
        let with_picture = lib.create_empty_song("Pic").unwrap();
        lib.set_song_thumbnail(&with_picture, Some("pic.png")).unwrap();
        let without = lib.create_empty_song("Plain").unwrap();
        assert_eq!(lib.delete_song(&with_picture).unwrap(), Some("pic.png".to_string()));
        assert_eq!(lib.delete_song(&without).unwrap(), None);
    }

    #[test]
    fn test_a_folder_with_saves_is_not_deleted_and_keeps_its_saves() {
        let lib = library();
        let folder = lib.create_empty_song("Busy").unwrap();
        lib.upsert_save(&new_guid(), &folder, "saves/a.json").unwrap();
        assert_eq!(lib.delete_song(&folder).unwrap_err(), "That folder still has saves.");
        assert!(lib.song(&folder).unwrap().is_some());
        assert_eq!(lib.saves_for_song(&folder).unwrap().len(), 1);
    }

    #[test]
    fn test_deleting_an_unknown_folder_is_an_error() {
        assert!(library().delete_song(&new_guid()).is_err());
    }

    #[test]
    fn test_renaming_a_song_changes_only_its_name() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        lib.rename_song(&id, "Chopin").unwrap();
        let song = lib.song(&id).unwrap().unwrap();
        assert_eq!(song.name, "Chopin");
        assert_eq!(lib.song_midi_path(&id).unwrap(), None);
    }

    #[test]
    fn test_renaming_a_song_to_its_own_name_succeeds() {
        let lib = library();
        let id = lib.create_empty_song("Same").unwrap();
        lib.rename_song(&id, "Same").unwrap();
        assert_eq!(lib.song(&id).unwrap().unwrap().name, "Same");
    }

    #[test]
    fn test_renaming_to_a_name_another_song_uses_is_refused_and_keeps_the_old_name() {
        let lib = library();
        let a = lib.create_empty_song("Taken").unwrap();
        let b = lib.create_empty_song("Mine").unwrap();
        assert_eq!(lib.rename_song(&b, "Taken").unwrap_err(), "That name is already used.");
        assert_eq!(lib.song(&b).unwrap().unwrap().name, "Mine");
        assert_eq!(lib.song(&a).unwrap().unwrap().name, "Taken");
    }

    #[test]
    fn test_renaming_an_unknown_song_is_an_error() {
        assert!(library().rename_song(&new_guid(), "x").is_err());
    }

    #[test]
    fn test_setting_a_midi_on_an_unknown_song_is_an_error() {
        assert!(library().set_song_midi(&new_guid(), "x.mid").is_err());
    }

    #[test]
    fn test_listing_includes_songs_made_by_saves_with_their_midi_paths() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"bytes");
        let lib = library();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&midi, "a.mid", Some(&new_guid()))).unwrap();
        let empty = lib.create_empty_song("Z folder").unwrap();
        let listed = lib.list_songs().unwrap();
        assert_eq!(listed.len(), 2);
        let from_save = listed.iter().find(|s| s.song_id == ids.song_id).unwrap();
        assert_eq!(from_save.midi_path, Some(midi));
        assert!(listed.iter().any(|s| s.song_id == empty && s.midi_path.is_none()));
    }

    #[test]
    fn test_a_new_song_from_a_save_with_a_missing_midi_has_no_midi_path() {
        let dir = tempfile::tempdir().unwrap();
        let gone = dir.path().join("gone.mid").to_string_lossy().to_string();
        let lib = library();
        let ids = lib.index_save(&dir.path().join("s.json"), &save_data(&gone, "gone.mid", Some(&new_guid()))).unwrap();
        assert_eq!(lib.song_midi_path(&ids.song_id).unwrap(), None);
    }

    #[test]
    fn test_indexing_another_save_does_not_overwrite_a_replaced_midi_path() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "a.mid", b"bytes");
        let other = write_midi(dir.path(), "b.mid", b"other");
        let lib = library();
        let first = lib.index_save(&dir.path().join("s1.json"), &save_data(&midi, "a.mid", Some(&new_guid()))).unwrap();
        lib.set_song_midi(&first.song_id, &other).unwrap();
        lib.index_save(&dir.path().join("s2.json"), &save_data(&midi, "a.mid", Some(&new_guid()))).unwrap();
        assert_eq!(lib.song_midi_path(&first.song_id).unwrap(), Some(other));
    }

    #[test]
    fn test_a_database_from_before_the_midi_column_is_upgraded_and_keeps_its_songs() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        {
            let conn = Connection::open(&path).unwrap();
            conn.execute_batch(
                "CREATE TABLE songs (song_id TEXT PRIMARY KEY, content_hash TEXT UNIQUE, name TEXT NOT NULL, thumbnail_path TEXT);
                 CREATE TABLE saves (save_id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(song_id) ON DELETE CASCADE, path TEXT NOT NULL UNIQUE, thumbnail_path TEXT);
                 INSERT INTO songs (song_id, name) VALUES ('old', 'Old.mid');",
            )
            .unwrap();
        }
        let lib = Library::open(&path).unwrap();
        assert_eq!(lib.song_midi_path("old").unwrap(), None);
        lib.set_song_midi("old", "C:\\x\\Old.mid").unwrap();
        assert_eq!(lib.song_midi_path("old").unwrap(), Some("C:\\x\\Old.mid".to_string()));
        drop(lib);
        assert_eq!(Library::open(&path).unwrap().list_songs().unwrap().len(), 1);
    }
}

mod test_text_sheet_songs {
    use super::*;

    const SHEET: &str = "[tu] w e";
    const SHEET_BPM: f64 = 96.5;

    fn old_database(path: &Path) {
        let conn = Connection::open(path).unwrap();
        conn.execute_batch(
            "CREATE TABLE songs (song_id TEXT PRIMARY KEY, content_hash TEXT UNIQUE, name TEXT NOT NULL, thumbnail_path TEXT, midi_path TEXT);
             CREATE TABLE saves (save_id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(song_id) ON DELETE CASCADE, path TEXT NOT NULL UNIQUE, thumbnail_path TEXT);
             INSERT INTO songs (song_id, name, midi_path) VALUES ('old', 'Old.mid', 'C:\\x\\Old.mid');",
        )
        .unwrap();
    }

    #[test]
    fn test_an_empty_folder_and_a_folder_with_a_midi_have_the_midi_source() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        assert_eq!(lib.song_source(&id).unwrap(), Some(SOURCE_MIDI.to_string()));
        lib.set_song_midi(&id, "C:\\x\\a.mid").unwrap();
        assert_eq!(lib.song_source(&id).unwrap(), Some(SOURCE_MIDI.to_string()));
    }

    #[test]
    fn test_a_database_from_before_the_source_column_is_upgraded_with_every_song_as_midi() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        old_database(&path);
        let lib = Library::open(&path).unwrap();
        assert_eq!(lib.song_source("old").unwrap(), Some(SOURCE_MIDI.to_string()));
        assert_eq!(lib.song_sheet("old").unwrap(), None);
        assert_eq!(lib.song_midi_path("old").unwrap(), Some("C:\\x\\Old.mid".to_string()));
        let sheet_id = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        drop(lib);
        let reopened = Library::open(&path).unwrap();
        assert_eq!(reopened.song_source(&sheet_id).unwrap(), Some(SOURCE_TEXT_SHEET.to_string()));
        assert_eq!(reopened.list_songs().unwrap().len(), 2);
    }

    #[test]
    fn test_a_text_sheet_song_round_trips_its_text_and_bpm() {
        let lib = library();
        let id = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        assert!(is_guid(&id));
        assert_eq!(lib.song_source(&id).unwrap(), Some(SOURCE_TEXT_SHEET.to_string()));
        assert_eq!(
            lib.song_sheet(&id).unwrap(),
            Some(SongSheet { text: SHEET.to_string(), bpm: SHEET_BPM })
        );
        assert_eq!(lib.song_midi_path(&id).unwrap(), None);
    }

    #[test]
    fn test_text_and_multiline_text_are_stored_exactly() {
        let lib = library();
        let text = "line one\r\n  line two \u{266a}\n";
        let id = lib.create_text_sheet_song("Sheet", text, SHEET_BPM).unwrap();
        assert_eq!(lib.song_sheet(&id).unwrap().unwrap().text, text);
    }

    #[test]
    fn test_a_text_sheet_song_is_listed_with_its_source() {
        let lib = library();
        let midi = lib.create_empty_song("Folder").unwrap();
        let sheet = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        let listed = lib.list_songs().unwrap();
        let source_of = |id: &str| listed.iter().find(|s| s.song_id == id).unwrap().source.clone();
        assert_eq!(source_of(&midi), SOURCE_MIDI);
        assert_eq!(source_of(&sheet), SOURCE_TEXT_SHEET);
    }

    #[test]
    fn test_text_sheet_songs_get_unique_names() {
        let lib = library();
        let a = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        let b = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        assert_eq!(lib.song(&a).unwrap().unwrap().name, "Sheet");
        assert_eq!(lib.song(&b).unwrap().unwrap().name, "Sheet 2");
    }

    #[test]
    fn test_an_unknown_song_has_no_source_and_no_sheet() {
        let lib = library();
        assert_eq!(lib.song_source("nope").unwrap(), None);
        assert_eq!(lib.song_sheet("nope").unwrap(), None);
    }

    #[test]
    fn test_a_midi_song_has_no_sheet() {
        let lib = library();
        let id = lib.create_empty_song("Folder").unwrap();
        assert_eq!(lib.song_sheet(&id).unwrap(), None);
    }

    #[test]
    fn test_a_text_sheet_song_can_be_renamed_and_deleted_like_a_folder() {
        let lib = library();
        let id = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        lib.rename_song(&id, "Renamed").unwrap();
        assert_eq!(lib.song(&id).unwrap().unwrap().name, "Renamed");
        assert_eq!(lib.song_sheet(&id).unwrap().unwrap().text, SHEET);
        lib.delete_song(&id).unwrap();
        assert_eq!(lib.song_source(&id).unwrap(), None);
    }

    fn sheet_save_data(song_id: &str, save_id: &str) -> Value {
        let mut data = save_data("", "Sheet", Some(save_id));
        data["metadata"]["text_sheet_song_id"] = json!(song_id);
        data
    }

    #[test]
    fn test_a_save_naming_a_text_sheet_song_lands_in_that_song() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        let id = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        let ids = lib
            .index_save(&dir.path().join("s.json"), &sheet_save_data(&id, &new_guid()))
            .unwrap();
        assert_eq!(ids.song_id, id);
        assert_eq!(lib.saves_for_song(&id).unwrap().len(), 1);
    }

    #[test]
    fn test_a_save_naming_an_unknown_song_falls_back_to_the_name() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        let ids = lib
            .index_save(&dir.path().join("s.json"), &sheet_save_data("no-such-song", &new_guid()))
            .unwrap();
        assert_eq!(lib.song(&ids.song_id).unwrap().unwrap().name, "Sheet");
    }

    #[test]
    fn test_a_save_naming_a_midi_song_does_not_land_in_it() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        let midi = lib.create_empty_song("Folder").unwrap();
        let ids = lib
            .index_save(&dir.path().join("s.json"), &sheet_save_data(&midi, &new_guid()))
            .unwrap();
        assert_ne!(ids.song_id, midi);
    }

    #[test]
    fn test_a_text_sheet_song_with_a_save_survives_listing_and_cannot_be_deleted() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        let id = lib.create_text_sheet_song("Sheet", SHEET, SHEET_BPM).unwrap();
        lib.index_save(&dir.path().join("s.json"), &sheet_save_data(&id, &new_guid())).unwrap();
        assert_eq!(lib.delete_song(&id).unwrap_err(), FOLDER_HAS_SAVES_MESSAGE);
        assert!(lib.list_songs().unwrap().iter().any(|s| s.song_id == id));
    }
}

#[cfg(target_os = "linux")]
mod test_linux_filesystems {
    use super::*;
    use std::ffi::OsStr;
    use std::os::unix::ffi::OsStrExt;
    use std::os::unix::fs::PermissionsExt;

    const READ_ONLY_FOLDER_MODE: u32 = 0o555;
    const NORMAL_FOLDER_MODE: u32 = 0o755;

    fn index(lib: &Library, path: &Path, midi: &str) -> SaveIds {
        lib.index_save(path, &save_data(midi, "song.mid", Some(&new_guid()))).unwrap()
    }

    #[test]
    fn test_names_that_differ_only_by_case_are_two_saves() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "song.mid", b"midi");
        let lib = library();
        let upper = index(&lib, &dir.path().join("Song.json"), &midi);
        let lower = index(&lib, &dir.path().join("song.json"), &midi);
        assert_ne!(upper.save_id, lower.save_id);
        assert_eq!(upper.song_id, lower.song_id);
        assert_eq!(lib.saves_for_song(&upper.song_id).unwrap().len(), 2);
    }

    #[test]
    fn test_a_symlinked_midi_file_hashes_the_same_as_the_real_one() {
        let dir = tempfile::tempdir().unwrap();
        let real = write_midi(dir.path(), "real.mid", b"midi bytes");
        let link = dir.path().join("link.mid");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let lib = library();
        let a = index(&lib, &dir.path().join("a.json"), &real);
        let b = index(&lib, &dir.path().join("b.json"), &link.to_string_lossy());
        assert_eq!(a.song_id, b.song_id);
    }

    #[test]
    fn test_a_symlinked_save_folder_prunes_by_the_path_it_was_listed_through() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "song.mid", b"midi");
        let real = dir.path().join("real");
        std::fs::create_dir_all(&real).unwrap();
        let link = dir.path().join("link");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        let lib = library();
        let kept = link.join("a.json");
        let ids = index(&lib, &kept, &midi);
        let keep: HashSet<String> = [kept.to_string_lossy().to_string()].into();
        lib.remove_missing_in_dir(&link, &keep).unwrap();
        assert!(lib.save(&ids.save_id).unwrap().is_some());
        lib.remove_missing_in_dir(&link, &HashSet::new()).unwrap();
        assert!(lib.save(&ids.save_id).unwrap().is_none());
    }

    #[test]
    fn test_a_file_name_that_is_not_valid_utf8_indexes_and_keeps_its_id() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "song.mid", b"midi");
        let odd = dir.path().join(OsStr::from_bytes(b"caf\xe9.json"));
        let lib = library();
        let data = save_data(&midi, "song.mid", None);
        let first = lib.index_save(&odd, &data).unwrap();
        let second = lib.index_save(&odd, &data).unwrap();
        assert_eq!(first, second);
    }

    #[test]
    fn test_a_name_with_a_backslash_and_a_colon_is_one_ordinary_path() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "song.mid", b"midi");
        let lib = library();
        let ids = index(&lib, &dir.path().join("a\\b:c.json"), &midi);
        assert!(lib.save(&ids.save_id).unwrap().unwrap().path.ends_with("a\\b:c.json"));
    }

    #[test]
    fn test_opening_in_a_read_only_folder_is_an_error_not_a_panic() {
        let dir = tempfile::tempdir().unwrap();
        let locked = dir.path().join("locked");
        std::fs::create_dir_all(&locked).unwrap();
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(READ_ONLY_FOLDER_MODE)).unwrap();
        let can_still_write = std::fs::write(locked.join("probe"), b"x").is_ok();
        let result = Library::open(&locked.join("library.db"));
        std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(NORMAL_FOLDER_MODE)).unwrap();
        if !can_still_write {
            assert!(result.is_err());
        }
    }

    #[test]
    fn test_the_wal_side_files_are_created_next_to_the_database_and_reopen_cleanly() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        let song = {
            let lib = Library::open(&path).unwrap();
            lib.song_for_hash("h", "Song").unwrap()
        };
        let reopened = Library::open(&path).unwrap();
        assert_eq!(reopened.song_for_hash("h", "x").unwrap(), song);
    }
}

mod test_song_for_midi_location {
    use super::*;

    #[test]
    fn test_a_midi_that_is_a_folders_midi_resolves_to_that_folder_without_making_a_hashed_song() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        assert_eq!(lib.song_for_midi_location(Path::new(&midi)).unwrap(), folder);
        assert_eq!(lib.list_songs().unwrap().len(), 1);
    }

    #[test]
    fn test_a_midi_in_no_folder_resolves_to_its_hashed_song() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = lib.song_for_midi_file(Path::new(&midi)).unwrap();
        assert_eq!(lib.song_for_midi_location(Path::new(&midi)).unwrap(), hashed);
    }

    #[test]
    fn test_a_different_midi_does_not_resolve_to_the_folder() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let other = write_midi(dir.path(), "Other.mid", b"other bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        assert_ne!(lib.song_for_midi_location(Path::new(&other)).unwrap(), folder);
    }

    #[test]
    fn test_a_missing_midi_in_no_folder_is_an_error() {
        let dir = tempfile::tempdir().unwrap();
        let lib = library();
        assert!(lib.song_for_midi_location(&dir.path().join("gone.mid")).is_err());
    }

    #[test]
    fn test_a_folders_midi_still_resolves_to_the_folder_after_the_file_is_gone() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        std::fs::remove_file(&midi).unwrap();
        assert_eq!(lib.song_for_midi_location(Path::new(&midi)).unwrap(), folder);
    }
}

mod test_song_origins {
    use super::*;

    const SCORE_URL: &str = "https://musescore.com/user/123/scores/456";
    const AUTHOR: &str = "Jane Composer";

    fn hashed_song_with_path(lib: &Library, hash: &str, midi: &str) -> String {
        let id = lib.song_for_hash(hash, "Etude.mid").unwrap();
        lib.set_song_midi(&id, midi).unwrap();
        id
    }

    fn old_database(path: &Path) {
        let conn = Connection::open(path).unwrap();
        conn.execute_batch(
            "CREATE TABLE songs (song_id TEXT PRIMARY KEY, content_hash TEXT UNIQUE, name TEXT NOT NULL, thumbnail_path TEXT, midi_path TEXT);
             CREATE TABLE saves (save_id TEXT PRIMARY KEY, song_id TEXT NOT NULL REFERENCES songs(song_id) ON DELETE CASCADE, path TEXT NOT NULL UNIQUE, thumbnail_path TEXT);
             INSERT INTO songs (song_id, name, midi_path) VALUES ('old', 'Old.mid', 'C:\\x\\Old.mid');",
        )
        .unwrap();
    }

    fn origin(author: Option<&str>) -> SongOrigin {
        SongOrigin { url: SCORE_URL.to_string(), author: author.map(str::to_string) }
    }

    #[test]
    fn test_a_song_has_no_origin_until_one_is_set() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        assert_eq!(lib.song_origin(&id).unwrap(), None);
        assert_eq!(lib.list_songs().unwrap()[0].origin, None);
    }

    #[test]
    fn test_an_origin_keeps_the_link_and_the_author() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        lib.set_song_origin(&id, &origin(Some(AUTHOR))).unwrap();
        assert_eq!(lib.song_origin(&id).unwrap(), Some(origin(Some(AUTHOR))));
        assert_eq!(lib.list_songs().unwrap()[0].origin, Some(origin(Some(AUTHOR))));
    }

    #[test]
    fn test_an_origin_without_an_author_keeps_only_the_link() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        lib.set_song_origin(&id, &origin(None)).unwrap();
        assert_eq!(lib.song_origin(&id).unwrap(), Some(origin(None)));
    }

    #[test]
    fn test_setting_an_origin_again_replaces_it() {
        let lib = library();
        let id = lib.create_empty_song("New folder").unwrap();
        lib.set_song_origin(&id, &origin(Some(AUTHOR))).unwrap();
        lib.set_song_origin(&id, &origin(None)).unwrap();
        assert_eq!(lib.song_origin(&id).unwrap(), Some(origin(None)));
    }

    #[test]
    fn test_an_origin_for_an_unknown_song_is_an_error() {
        let lib = library();
        assert!(lib.set_song_origin("nope", &origin(None)).is_err());
    }

    #[test]
    fn test_the_origin_of_an_unknown_song_is_none() {
        let lib = library();
        assert_eq!(lib.song_origin("nope").unwrap(), None);
    }

    #[test]
    fn test_the_origin_survives_choosing_a_midi_and_a_merge_with_a_hashed_song() {
        let dir = tempfile::tempdir().unwrap();
        let midi = write_midi(dir.path(), "Etude.mid", b"bytes");
        let lib = library();
        let hashed = hashed_song_with_path(&lib, "h1", &midi);
        lib.upsert_save(&new_guid(), &hashed, "C:\\saves\\old.json").unwrap();
        let folder = lib.create_empty_song("New folder").unwrap();
        lib.set_song_origin(&folder, &origin(Some(AUTHOR))).unwrap();
        lib.set_song_midi(&folder, &midi).unwrap();
        assert_eq!(lib.song_origin(&folder).unwrap(), Some(origin(Some(AUTHOR))));
    }

    #[test]
    fn test_a_database_from_before_the_origin_columns_is_upgraded_and_keeps_its_songs() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.db");
        old_database(&path);
        let lib = Library::open(&path).unwrap();
        assert_eq!(lib.song_origin("old").unwrap(), None);
        lib.set_song_origin("old", &origin(Some(AUTHOR))).unwrap();
        drop(lib);
        assert_eq!(Library::open(&path).unwrap().song_origin("old").unwrap(), Some(origin(Some(AUTHOR))));
    }
}
