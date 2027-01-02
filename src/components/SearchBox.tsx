import { useRef, useState } from "react";
import { Floating, useDismiss } from "./Menu";
import { PlaylistCover } from "./PlaylistCover";
import { useSongMenu } from "./useSongMenu";
import { formatTime } from "./TransportBar";
import { FAVORITES_ID, formatDate, homeOf, songName, type Playlist } from "../lib/playlist";
import { usePlaylist } from "../state/PlaylistContext";
import { useDurations } from "../state/useDurations";

const MAX_RESULTS = 30;

/** Every song in every playlist whose name matches, listed once. */
export function searchSongs(playlists: Playlist[], query: string): { file: string; playlist: Playlist }[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const found = new Set(playlists.flatMap((p) => p.files).filter((file) => songName(file).toLowerCase().includes(needle)));
  return [...found].slice(0, MAX_RESULTS).map((file) => ({ file, playlist: homeOf(playlists, file)! }));
}

export function SearchBox() {
  const { playlists, play, select } = usePlaylist();
  const songMenu = useSongMenu();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = searchSongs(playlists, query);
  const shown = open && query.trim() !== "";
  const durations = useDurations(shown ? results.map((r) => r.file) : []);
  useDismiss(shown, () => setOpen(false), () => input.current);

  function choose(file: string, playlist: Playlist) {
    select(playlist.id);
    play(playlist.files, playlist.files.indexOf(file));
    setOpen(false);
  }

  const box = input.current?.getBoundingClientRect();

  return (
    <div className="search-box">
      <input
        ref={input}
        type="search"
        className="search-box__input"
        aria-label="Search all songs"
        placeholder="Search all songs"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) choose(results[0].file, results[0].playlist);
        }}
      />
      {shown && box && (
        <Floating anchor={box} className="search-results">
          {results.map(({ file, playlist }) => {
            const added = formatDate(playlist.added?.[file]);
            return (
              <button
                key={file}
                type="button"
                className="media-row"
                onClick={() => choose(file, playlist)}
                onContextMenu={(e) => songMenu.open(e, file, playlist.id)}
              >
                <PlaylistCover cover={playlist.cover} favorite={playlist.id === FAVORITES_ID} />
                <span className="media-row__text search-results__text">
                  <span className="media-row__title">{songName(file)}</span>
                  <span className="media-row__meta">
                    {playlist.name}
                    {added && ` · Added ${added}`}
                  </span>
                </span>
                <span className="media-row__meta">{durations[file] != null ? formatTime(durations[file]) : ""}</span>
              </button>
            );
          })}
          {results.length === 0 && <p className="side-column__empty">No songs match.</p>}
        </Floating>
      )}
      {songMenu.element}
    </div>
  );
}
