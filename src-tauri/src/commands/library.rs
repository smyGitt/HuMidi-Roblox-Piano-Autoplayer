//! Playlists that are not tied to a folder keep their own copies of songs under
//! the app's data directory, so the originals can move or be deleted.
//! Nothing here deletes a file: what leaves a playlist goes to `.trash`.

use std::path::{Path, PathBuf};

use tauri::Manager;

use super::*;

const TRASH: &str = ".trash";

fn library_root<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("playlists"))
}

/// `None` if the song can be played, otherwise what is wrong with it.
pub fn song_problem(path: &str) -> Option<&'static str> {
    if !Path::new(path).is_file() {
        Some("missing")
    } else if parse_midi_structure_logic(path).is_err() {
        Some("corrupt")
    } else {
        None
    }
}

/// A free name in `dir` for `name`, or the file there that is already identical.
fn place_for(dir: &Path, name: &Path, content: &[u8]) -> PathBuf {
    let stem = name.file_stem().unwrap_or_default().to_string_lossy();
    let extension = name.extension().unwrap_or_default().to_string_lossy();
    let mut candidate = dir.join(name);
    let mut number = 2;
    while candidate.exists() && std::fs::read(&candidate).map_or(true, |found| found != content) {
        candidate = dir.join(format!("{stem} ({number}).{extension}"));
        number += 1;
    }
    candidate
}

pub fn import_into(file: &Path, dir: &Path) -> Result<PathBuf, String> {
    if file.parent() == Some(dir) {
        return Ok(file.to_path_buf());
    }
    let name = file.file_name().ok_or("Not a file")?;
    let content = std::fs::read(file).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let target = place_for(dir, Path::new(name), &content);
    if !target.exists() {
        std::fs::write(&target, content).map_err(|e| e.to_string())?;
    }
    Ok(target)
}

/// Moves a file inside `root` to its trash; anything outside is left alone.
pub fn trash_within(file: &Path, root: &Path) -> Result<bool, String> {
    let (Ok(file), Ok(root)) = (file.canonicalize(), root.canonicalize()) else {
        return Ok(false);
    };
    let trash = root.join(TRASH);
    if !file.starts_with(&root) || file.starts_with(&trash) {
        return Ok(false);
    }
    let name = file.file_name().ok_or("Not a file")?;
    let content = std::fs::read(&file).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&trash).map_err(|e| e.to_string())?;
    let target = place_for(&trash, Path::new(name), &content);
    std::fs::rename(&file, target).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn library_dir<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<String, String> {
    Ok(library_root(&app)?.to_string_lossy().into_owned())
}

/// Copies a song into a playlist's own folder and returns where it now is.
#[tauri::command]
pub async fn import_song<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    file: String,
    playlist: String,
) -> Result<String, String> {
    // The id names a directory, so it may not climb out of the library.
    if playlist.is_empty() || !playlist.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("Invalid playlist".to_string());
    }
    let dir = library_root(&app)?.join(playlist);
    run_blocking(move || {
        if let Some(problem) = song_problem(&file) {
            return Err(problem.to_string());
        }
        import_into(Path::new(&file), &dir).map(|p| p.to_string_lossy().into_owned())
    })
    .await
}

#[tauri::command]
pub async fn discard_song<R: tauri::Runtime>(app: tauri::AppHandle<R>, file: String) -> Result<bool, String> {
    let root = library_root(&app)?;
    run_blocking(move || trash_within(Path::new(&file), &root)).await
}

#[tauri::command]
pub async fn check_songs(files: Vec<String>) -> Result<Vec<Option<&'static str>>, String> {
    run_blocking(move || Ok(files.iter().map(|f| song_problem(f)).collect())).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_without_overwriting_and_trashes_only_its_own_files() {
        let base = tempfile::tempdir().unwrap();
        let root = base.path().join("library");
        let dir = root.join("list");
        let (one, two) = (base.path().join("one"), base.path().join("two"));
        std::fs::create_dir_all(&one).unwrap();
        std::fs::create_dir_all(&two).unwrap();
        std::fs::write(one.join("a.mid"), "first").unwrap();
        std::fs::write(two.join("a.mid"), "second").unwrap();

        let first = import_into(&one.join("a.mid"), &dir).unwrap();
        assert_eq!(import_into(&one.join("a.mid"), &dir).unwrap(), first);
        let second = import_into(&two.join("a.mid"), &dir).unwrap();
        assert_eq!(second, dir.join("a (2).mid"));

        assert!(!trash_within(&one.join("a.mid"), &root).unwrap());
        assert!(one.join("a.mid").exists());
        assert!(trash_within(&first, &root).unwrap());
        assert!(!first.exists());
        assert_eq!(std::fs::read_to_string(root.join(TRASH).join("a.mid")).unwrap(), "first");
    }

    #[test]
    fn tells_missing_from_corrupt() {
        let dir = tempfile::tempdir().unwrap();
        let bad = dir.path().join("bad.mid");
        std::fs::write(&bad, "not midi").unwrap();
        assert_eq!(song_problem(bad.to_str().unwrap()), Some("corrupt"));
        assert_eq!(song_problem(dir.path().join("none.mid").to_str().unwrap()), Some("missing"));
    }
}
