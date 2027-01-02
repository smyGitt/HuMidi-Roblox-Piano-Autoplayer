use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::collections::HashSet;
use std::path::Path;

const GUID_BYTES: usize = 16;
const GUID_VERSION_BYTE: usize = 6;
const GUID_VARIANT_BYTE: usize = 8;
const GUID_VERSION_CLEAR: u8 = 0x0f;
const GUID_VERSION_SET: u8 = 0x40;
const GUID_VARIANT_CLEAR: u8 = 0x3f;
const GUID_VARIANT_SET: u8 = 0x80;
const GUID_GROUP_LENGTHS: [usize; 5] = [8, 4, 4, 4, 12];
const GUID_GROUP_BYTES: [usize; 5] = [4, 2, 2, 2, 6];
const BUSY_TIMEOUT_MS: u64 = 5000;
const UNKNOWN_SONG_NAME: &str = "Unknown MIDI";
const FIRST_DUPLICATE_SUFFIX: u32 = 2;
pub const SOURCE_MIDI: &str = "midi";
pub const SOURCE_TEXT_SHEET: &str = "text_sheet";
const TEXT_SHEET_SONG_ID_KEY: &str = "text_sheet_song_id";

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS songs (
    song_id TEXT PRIMARY KEY,
    content_hash TEXT UNIQUE,
    name TEXT NOT NULL,
    thumbnail_path TEXT
);
CREATE TABLE IF NOT EXISTS saves (
    save_id TEXT PRIMARY KEY,
    song_id TEXT NOT NULL REFERENCES songs(song_id) ON DELETE CASCADE,
    path TEXT NOT NULL UNIQUE,
    thumbnail_path TEXT
);
CREATE INDEX IF NOT EXISTS saves_by_song ON saves(song_id);
CREATE UNIQUE INDEX IF NOT EXISTS songs_by_name_without_hash ON songs(name) WHERE content_hash IS NULL;
";

pub struct Library {
    conn: Connection,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SongRow {
    pub song_id: String,
    pub content_hash: Option<String>,
    pub name: String,
    pub thumbnail_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SongEntry {
    pub song_id: String,
    pub name: String,
    pub midi_path: Option<String>,
    pub source: String,
    pub origin: Option<SongOrigin>,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct SongOrigin {
    pub url: String,
    pub author: Option<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SongSheet {
    pub text: String,
    pub bpm: f64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaveRow {
    pub save_id: String,
    pub song_id: String,
    pub path: String,
    pub thumbnail_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaveIds {
    pub save_id: String,
    pub song_id: String,
}

/// A song imported from a MIDI file is named after the file without a trailing .mid or .midi
/// (case-insensitive, last extension only). Only the extension is removed: a name that would be left empty
/// keeps the full file name.
fn song_name_from_midi_file_name(file_name: &str) -> String {
    let trimmed = file_name.trim();
    let lower = trimmed.to_ascii_lowercase();
    for extension in [".midi", ".mid"] {
        if lower.ends_with(extension) {
            let stem = trimmed[..trimmed.len() - extension.len()].trim();
            if !stem.is_empty() {
                return stem.to_string();
            }
            break;
        }
    }
    trimmed.to_string()
}

fn sql_error(e: rusqlite::Error) -> String {
    e.to_string()
}

const NAME_USED_MESSAGE: &str = "That name is already used.";
const FOLDER_HAS_SAVES_MESSAGE: &str = "That folder still has saves.";

pub fn new_guid() -> String {
    let mut bytes: [u8; GUID_BYTES] = rand::random();
    bytes[GUID_VERSION_BYTE] = (bytes[GUID_VERSION_BYTE] & GUID_VERSION_CLEAR) | GUID_VERSION_SET;
    bytes[GUID_VARIANT_BYTE] = (bytes[GUID_VARIANT_BYTE] & GUID_VARIANT_CLEAR) | GUID_VARIANT_SET;
    let mut groups = Vec::with_capacity(GUID_GROUP_BYTES.len());
    let mut start = 0;
    for len in GUID_GROUP_BYTES {
        let group: String = bytes[start..start + len].iter().map(|b| format!("{b:02x}")).collect();
        groups.push(group);
        start += len;
    }
    groups.join("-")
}

pub fn is_guid_text(s: &str) -> bool {
    let groups: Vec<&str> = s.split('-').collect();
    groups.len() == GUID_GROUP_LENGTHS.len()
        && groups
            .iter()
            .zip(GUID_GROUP_LENGTHS)
            .all(|(g, len)| g.len() == len && g.chars().all(|c| c.is_ascii_hexdigit()))
}

pub fn hash_bytes(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn song_from_row(row: &rusqlite::Row) -> rusqlite::Result<SongRow> {
    Ok(SongRow {
        song_id: row.get(0)?,
        content_hash: row.get(1)?,
        name: row.get(2)?,
        thumbnail_path: row.get(3)?,
    })
}

fn save_from_row(row: &rusqlite::Row) -> rusqlite::Result<SaveRow> {
    Ok(SaveRow {
        save_id: row.get(0)?,
        song_id: row.get(1)?,
        path: row.get(2)?,
        thumbnail_path: row.get(3)?,
    })
}

fn origin_from_columns(url: Option<String>, author: Option<String>) -> Option<SongOrigin> {
    url.map(|url| SongOrigin { url, author })
}

fn add_songs_column_if_missing(conn: &Connection, column: &str, definition: &str) -> Result<(), String> {
    let present: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('songs') WHERE name = ?1)",
            [column],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    if !present {
        conn.execute_batch(&format!("ALTER TABLE songs ADD COLUMN {column} {definition};"))
            .map_err(sql_error)?;
    }
    Ok(())
}

impl Library {
    fn from_connection(conn: Connection, write_ahead_log: bool) -> Result<Self, String> {
        conn.busy_timeout(std::time::Duration::from_millis(BUSY_TIMEOUT_MS))
            .map_err(sql_error)?;
        if write_ahead_log {
            conn.execute_batch("PRAGMA journal_mode=WAL;").map_err(sql_error)?;
        }
        conn.pragma_update(None, "foreign_keys", true).map_err(sql_error)?;
        conn.execute_batch(SCHEMA).map_err(sql_error)?;
        add_songs_column_if_missing(&conn, "midi_path", "TEXT")?;
        add_songs_column_if_missing(&conn, "source", "TEXT NOT NULL DEFAULT 'midi'")?;
        add_songs_column_if_missing(&conn, "sheet_text", "TEXT")?;
        add_songs_column_if_missing(&conn, "sheet_bpm", "REAL")?;
        add_songs_column_if_missing(&conn, "origin_url", "TEXT")?;
        add_songs_column_if_missing(&conn, "origin_author", "TEXT")?;
        let library = Library { conn };
        library.merge_folder_duplicates()?;
        Ok(library)
    }

    pub fn open(path: &Path) -> Result<Self, String> {
        Self::from_connection(Connection::open(path).map_err(sql_error)?, true)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        Self::from_connection(Connection::open_in_memory().map_err(sql_error)?, false)
    }

    pub fn song_for_hash(&self, hash: &str, name: &str) -> Result<String, String> {
        self.conn
            .execute(
                "INSERT INTO songs (song_id, content_hash, name) VALUES (?1, ?2, ?3)
                 ON CONFLICT(content_hash) DO NOTHING",
                params![new_guid(), hash, name],
            )
            .map_err(sql_error)?;
        self.conn
            .query_row("SELECT song_id FROM songs WHERE content_hash = ?1", [hash], |r| r.get(0))
            .map_err(sql_error)
    }

    pub fn song_for_name(&self, name: &str) -> Result<String, String> {
        self.conn
            .execute(
                "INSERT INTO songs (song_id, name) VALUES (?1, ?2)
                 ON CONFLICT(name) WHERE content_hash IS NULL DO NOTHING",
                params![new_guid(), name],
            )
            .map_err(sql_error)?;
        self.conn
            .query_row(
                "SELECT song_id FROM songs WHERE content_hash IS NULL AND name = ?1",
                [name],
                |r| r.get(0),
            )
            .map_err(sql_error)
    }

    pub fn song_for_midi_file(&self, path: &Path) -> Result<String, String> {
        let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| UNKNOWN_SONG_NAME.to_string());
        self.song_for_hash(&hash_bytes(&bytes), &name)
    }

    pub fn song_for_midi_location(&self, path: &Path) -> Result<String, String> {
        match self.folder_for_midi_path(&path.to_string_lossy())? {
            Some(folder) => Ok(folder),
            None => self.song_for_midi_file(path),
        }
    }

    pub fn song(&self, song_id: &str) -> Result<Option<SongRow>, String> {
        self.conn
            .query_row(
                "SELECT song_id, content_hash, name, thumbnail_path FROM songs WHERE song_id = ?1",
                [song_id],
                song_from_row,
            )
            .optional()
            .map_err(sql_error)
    }

    fn unused_name_without_hash(&self, base_name: &str) -> Result<String, String> {
        let mut name = base_name.to_string();
        let mut suffix = FIRST_DUPLICATE_SUFFIX;
        while self.name_taken_without_hash(&name)? {
            name = format!("{base_name} {suffix}");
            suffix += 1;
        }
        Ok(name)
    }

    pub fn create_text_sheet_song(&self, base_name: &str, text: &str, bpm: f64) -> Result<String, String> {
        let name = self.unused_name_without_hash(base_name)?;
        let song_id = new_guid();
        self.conn
            .execute(
                "INSERT INTO songs (song_id, name, source, sheet_text, sheet_bpm) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![song_id, name, SOURCE_TEXT_SHEET, text, bpm],
            )
            .map_err(sql_error)?;
        Ok(song_id)
    }

    pub fn song_source(&self, song_id: &str) -> Result<Option<String>, String> {
        self.conn
            .query_row("SELECT source FROM songs WHERE song_id = ?1", [song_id], |r| r.get(0))
            .optional()
            .map_err(sql_error)
    }

    pub fn song_sheet(&self, song_id: &str) -> Result<Option<SongSheet>, String> {
        let row = self
            .conn
            .query_row(
                "SELECT sheet_text, sheet_bpm FROM songs WHERE song_id = ?1",
                [song_id],
                |r| Ok((r.get::<_, Option<String>>(0)?, r.get::<_, Option<f64>>(1)?)),
            )
            .optional()
            .map_err(sql_error)?;
        Ok(match row {
            Some((Some(text), Some(bpm))) => Some(SongSheet { text, bpm }),
            _ => None,
        })
    }

    pub fn create_empty_song(&self, base_name: &str) -> Result<String, String> {
        let name = self.unused_name_without_hash(base_name)?;
        let song_id = new_guid();
        self.conn
            .execute(
                "INSERT INTO songs (song_id, name) VALUES (?1, ?2)",
                params![song_id, name],
            )
            .map_err(sql_error)?;
        Ok(song_id)
    }

    fn name_taken_without_hash(&self, name: &str) -> Result<bool, String> {
        self.conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM songs WHERE content_hash IS NULL AND name = ?1)",
                [name],
                |r| r.get(0),
            )
            .map_err(sql_error)
    }

    pub fn song_midi_path(&self, song_id: &str) -> Result<Option<String>, String> {
        Ok(self
            .conn
            .query_row("SELECT midi_path FROM songs WHERE song_id = ?1", [song_id], |r| {
                r.get::<_, Option<String>>(0)
            })
            .optional()
            .map_err(sql_error)?
            .flatten())
    }

    pub fn set_song_midi(&self, song_id: &str, midi_path: &str) -> Result<(), String> {
        let changed = self
            .conn
            .execute(
                "UPDATE songs SET midi_path = ?2 WHERE song_id = ?1",
                params![song_id, midi_path],
            )
            .map_err(sql_error)?;
        if changed == 0 {
            return Err(format!("No song with id {song_id}."));
        }
        if let Some(name) = Path::new(midi_path).file_name() {
            self.conn
                .execute(
                    "UPDATE OR IGNORE songs SET name = ?2 WHERE song_id = ?1",
                    params![song_id, song_name_from_midi_file_name(&name.to_string_lossy())],
                )
                .map_err(sql_error)?;
        }
        self.merge_folder_duplicates()
    }

    pub fn set_song_origin(&self, song_id: &str, origin: &SongOrigin) -> Result<(), String> {
        let changed = self
            .conn
            .execute(
                "UPDATE songs SET origin_url = ?2, origin_author = ?3 WHERE song_id = ?1",
                params![song_id, origin.url, origin.author],
            )
            .map_err(sql_error)?;
        if changed == 0 {
            return Err(format!("No song with id {song_id}."));
        }
        Ok(())
    }

    pub fn song_origin(&self, song_id: &str) -> Result<Option<SongOrigin>, String> {
        Ok(self
            .conn
            .query_row(
                "SELECT origin_url, origin_author FROM songs WHERE song_id = ?1",
                [song_id],
                |r| Ok(origin_from_columns(r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(sql_error)?
            .flatten())
    }

    pub fn delete_song(&self, song_id: &str) -> Result<Option<String>, String> {
        let song = self.song(song_id)?.ok_or_else(|| format!("No song with id {song_id}."))?;
        let has_saves: bool = self
            .conn
            .query_row("SELECT EXISTS(SELECT 1 FROM saves WHERE song_id = ?1)", [song_id], |r| r.get(0))
            .map_err(sql_error)?;
        if has_saves {
            return Err(FOLDER_HAS_SAVES_MESSAGE.to_string());
        }
        self.conn
            .execute("DELETE FROM songs WHERE song_id = ?1", [song_id])
            .map_err(sql_error)?;
        Ok(song.thumbnail_path)
    }

    pub fn rename_song(&self, song_id: &str, name: &str) -> Result<(), String> {
        match self
            .conn
            .execute("UPDATE songs SET name = ?2 WHERE song_id = ?1", params![song_id, name])
        {
            Ok(0) => Err(format!("No song with id {song_id}.")),
            Ok(_) => Ok(()),
            Err(rusqlite::Error::SqliteFailure(failure, _))
                if failure.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                Err(NAME_USED_MESSAGE.to_string())
            }
            Err(e) => Err(sql_error(e)),
        }
    }

    fn remember_midi_path(&self, song_id: &str, midi_path: &str) -> Result<(), String> {
        self.conn
            .execute(
                "UPDATE songs SET midi_path = ?2 WHERE song_id = ?1 AND midi_path IS NULL",
                params![song_id, midi_path],
            )
            .map_err(sql_error)?;
        Ok(())
    }

    pub fn merge_folder_duplicates(&self) -> Result<(), String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT f.song_id, h.song_id FROM songs f
                 JOIN songs h ON h.midi_path = f.midi_path AND h.content_hash IS NOT NULL
                 WHERE f.content_hash IS NULL AND f.midi_path IS NOT NULL
                 ORDER BY f.name, f.song_id",
            )
            .map_err(sql_error)?;
        let pairs = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(sql_error)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(sql_error)?;
        for (folder, duplicate) in pairs {
            self.conn
                .execute("UPDATE saves SET song_id = ?1 WHERE song_id = ?2", params![folder, duplicate])
                .map_err(sql_error)?;
            self.conn
                .execute(
                    "UPDATE songs SET thumbnail_path = (SELECT thumbnail_path FROM songs WHERE song_id = ?2)
                     WHERE song_id = ?1 AND thumbnail_path IS NULL",
                    params![folder, duplicate],
                )
                .map_err(sql_error)?;
            self.conn
                .execute("DELETE FROM songs WHERE song_id = ?1", [duplicate])
                .map_err(sql_error)?;
        }
        Ok(())
    }

    pub fn list_songs(&self) -> Result<Vec<SongEntry>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT song_id, name, midi_path, source, origin_url, origin_author FROM songs
                 WHERE content_hash IS NULL OR EXISTS(SELECT 1 FROM saves WHERE saves.song_id = songs.song_id)
                 ORDER BY name, song_id",
            )
            .map_err(sql_error)?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SongEntry {
                    song_id: r.get(0)?,
                    name: r.get(1)?,
                    midi_path: r.get(2)?,
                    source: r.get(3)?,
                    origin: origin_from_columns(r.get(4)?, r.get(5)?),
                })
            })
            .map_err(sql_error)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(sql_error)
    }

    pub fn set_song_thumbnail(&self, song_id: &str, thumbnail: Option<&str>) -> Result<(), String> {
        let changed = self
            .conn
            .execute(
                "UPDATE songs SET thumbnail_path = ?2 WHERE song_id = ?1",
                params![song_id, thumbnail],
            )
            .map_err(sql_error)?;
        if changed == 0 {
            return Err(format!("No song with id {song_id}."));
        }
        Ok(())
    }

    pub fn upsert_save(&self, save_id: &str, song_id: &str, path: &str) -> Result<(), String> {
        let tx = self.conn.unchecked_transaction().map_err(sql_error)?;
        tx.execute(
            "DELETE FROM saves WHERE path = ?1 AND save_id != ?2",
            params![path, save_id],
        )
        .map_err(sql_error)?;
        tx.execute(
            "INSERT INTO saves (save_id, song_id, path) VALUES (?1, ?2, ?3)
             ON CONFLICT(save_id) DO UPDATE SET song_id = excluded.song_id, path = excluded.path",
            params![save_id, song_id, path],
        )
        .map_err(sql_error)?;
        tx.commit().map_err(sql_error)
    }

    pub fn save(&self, save_id: &str) -> Result<Option<SaveRow>, String> {
        self.conn
            .query_row(
                "SELECT save_id, song_id, path, thumbnail_path FROM saves WHERE save_id = ?1",
                [save_id],
                save_from_row,
            )
            .optional()
            .map_err(sql_error)
    }

    pub fn save_id_for_path(&self, path: &str) -> Result<Option<String>, String> {
        self.conn
            .query_row("SELECT save_id FROM saves WHERE path = ?1", [path], |r| r.get(0))
            .optional()
            .map_err(sql_error)
    }

    pub fn saves_for_song(&self, song_id: &str) -> Result<Vec<SaveRow>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT save_id, song_id, path, thumbnail_path FROM saves WHERE song_id = ?1 ORDER BY path",
            )
            .map_err(sql_error)?;
        let rows = stmt.query_map([song_id], save_from_row).map_err(sql_error)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(sql_error)
    }

    pub fn move_save(&self, old_path: &str, new_path: &str) -> Result<(), String> {
        let tx = self.conn.unchecked_transaction().map_err(sql_error)?;
        tx.execute(
            "DELETE FROM saves WHERE path = ?2 AND path != ?1",
            params![old_path, new_path],
        )
        .map_err(sql_error)?;
        tx.execute(
            "UPDATE saves SET path = ?2 WHERE path = ?1",
            params![old_path, new_path],
        )
        .map_err(sql_error)?;
        tx.commit().map_err(sql_error)
    }

    pub fn remove_save_by_path(&self, path: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM saves WHERE path = ?1", [path])
            .map_err(sql_error)?;
        Ok(())
    }

    pub fn set_save_thumbnail(&self, save_id: &str, thumbnail: Option<&str>) -> Result<(), String> {
        let changed = self
            .conn
            .execute(
                "UPDATE saves SET thumbnail_path = ?2 WHERE save_id = ?1",
                params![save_id, thumbnail],
            )
            .map_err(sql_error)?;
        if changed == 0 {
            return Err(format!("No save with id {save_id}."));
        }
        Ok(())
    }

    pub fn remove_missing_in_dir(&self, dir: &Path, keep: &HashSet<String>) -> Result<(), String> {
        let mut stmt = self.conn.prepare("SELECT path FROM saves").map_err(sql_error)?;
        let stale: Vec<String> = stmt
            .query_map([], |r| r.get::<_, String>(0))
            .map_err(sql_error)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(sql_error)?
            .into_iter()
            .filter(|p| Path::new(p).parent() == Some(dir) && !keep.contains(p))
            .collect();
        for path in stale {
            self.remove_save_by_path(&path)?;
        }
        Ok(())
    }

    fn folder_for_midi_path(&self, midi_path: &str) -> Result<Option<String>, String> {
        self.conn
            .query_row(
                "SELECT song_id FROM songs WHERE content_hash IS NULL AND midi_path = ?1 ORDER BY name, song_id LIMIT 1",
                [midi_path],
                |r| r.get(0),
            )
            .optional()
            .map_err(sql_error)
    }

    fn song_for_save_data(&self, data: &Value) -> Result<String, String> {
        let metadata = data.get("metadata");
        if let Some(id) = metadata
            .and_then(|m| m.get(TEXT_SHEET_SONG_ID_KEY))
            .and_then(|v| v.as_str())
        {
            if self.song_source(id)?.as_deref() == Some(SOURCE_TEXT_SHEET) {
                return Ok(id.to_string());
            }
        }
        let name = metadata
            .and_then(|m| m.get("source_midi_filename"))
            .and_then(|v| v.as_str())
            .unwrap_or(UNKNOWN_SONG_NAME);
        let midi_file = metadata
            .and_then(|m| m.get("playback_settings"))
            .and_then(|s| s.get("midi_file"))
            .and_then(|v| v.as_str())
            .filter(|p| !p.is_empty());
        let readable = midi_file.and_then(|p| std::fs::read(p).ok().map(|bytes| (p, bytes)));
        if let Some((path, _)) = &readable {
            if let Some(folder) = self.folder_for_midi_path(path)? {
                self.merge_folder_duplicates()?;
                return Ok(folder);
            }
        }
        match readable {
            Some((path, bytes)) => {
                let song_id = self.song_for_hash(&hash_bytes(&bytes), name)?;
                self.remember_midi_path(&song_id, path)?;
                Ok(song_id)
            }
            None => self.song_for_name(name),
        }
    }

    pub fn index_save(&self, path: &Path, data: &Value) -> Result<SaveIds, String> {
        let path_text = path.to_string_lossy().to_string();
        let file_id = data
            .get("metadata")
            .and_then(|m| m.get("save_id"))
            .and_then(|v| v.as_str())
            .filter(|s| is_guid_text(s));

        let save_id = match file_id {
            Some(id) => match self.save(id)? {
                Some(row) if row.path == path_text => {
                    return Ok(SaveIds { save_id: row.save_id, song_id: row.song_id });
                }
                Some(row) if Path::new(&row.path).exists() => new_guid(),
                _ => id.to_string(),
            },
            None => match self.save_id_for_path(&path_text)? {
                Some(id) => {
                    let row = self.save(&id)?.ok_or("Save row disappeared.")?;
                    return Ok(SaveIds { save_id: row.save_id, song_id: row.song_id });
                }
                None => new_guid(),
            },
        };

        let song_id = self.song_for_save_data(data)?;
        self.upsert_save(&save_id, &song_id, &path_text)?;
        Ok(SaveIds { save_id, song_id })
    }

    pub fn index_file(&self, path: &Path) -> Result<SaveIds, String> {
        let content = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
        let data: Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
        self.index_save(path, &data)
    }
}

#[cfg(test)]
mod tests;
