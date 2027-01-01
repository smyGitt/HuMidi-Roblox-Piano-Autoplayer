import { useState } from "react";
import {
  ArrowBendDownRightIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  ListPlusIcon,
  MusicNoteIcon,
  PencilSimpleIcon,
  PlayIcon,
  PlaylistIcon,
  PlusIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  StopIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { AddSongsDialog } from "../../dialogs/AddSongsDialog";
import { Select } from "../../components/Field";
import { useLibrarySongs } from "../../lib/useLibrarySongs";
import { usePlaylists } from "../../state/PlaylistsContext";
import { playableSongIds, playlistCover } from "./playlists";
import { songsNeedingSaves, usableSave } from "./saveNeeds";
import { saveLabel, savesOfSong, type SongSaveRow } from "./songSaves";
import { PlaylistTitleEditor } from "./PlaylistTitleEditor";
import { useAddToPlaylist } from "./useAddToPlaylist";
import { useSongSaves } from "./useSongSaves";
import type { usePlaylistPlayback } from "./usePlaylistPlayback";
import "../../styles/playlists.css";

type PlaylistPlayer = ReturnType<typeof usePlaylistPlayback>;

const MISSING_PLAYLIST_TEXT = "That playlist is gone.";
const MISSING_SONG_TEXT = "Song no longer in the library";
const EMPTY_TEXT = "No songs yet. Add some from your library.";
const NEEDS_SAVE_TEXT = "Needs a save";
const GENERATE_SAVES_LABEL = "Generate saves";
const NO_SAVES: SongSaveRow[] = [];

interface PlaylistPageProps {
  playlistId: string;
  player: PlaylistPlayer;
  onDeleted: () => void;
  refreshKey?: number;
  renameOnOpen?: boolean;
}

function countText(count: number): string {
  return `${count} ${count === 1 ? "song" : "songs"}`;
}

function needText(count: number): string {
  return `${count} ${count === 1 ? "song needs" : "songs need"} a save`;
}

function Thumb({ src }: { src: string | null }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = src && src !== failedSrc ? src : null;
  return shown ? (
    <img src={shown} alt="" onError={() => setFailedSrc(shown)} />
  ) : (
    <span className="playlist-page__placeholder">
      <MusicNoteIcon weight="fill" />
    </span>
  );
}

export function PlaylistPage({ playlistId, player, onDeleted, refreshKey = 0, renameOnOpen = false }: PlaylistPageProps) {
  const playlistsApi = usePlaylists();
  const addToPlaylist = useAddToPlaylist();
  const loadedSaves = useSongSaves(refreshKey);
  const saves = loadedSaves ?? NO_SAVES;
  const { songs, thumbnails } = useLibrarySongs();
  const [renaming, setRenaming] = useState(renameOnOpen);
  const [adding, setAdding] = useState(false);
  const playlist = playlistsApi.playlists.find((p) => p.id === playlistId) ?? null;

  if (!playlist) return <Label className="playlist-page__missing">{MISSING_PLAYLIST_TEXT}</Label>;

  const byId = new Map(songs.map((s) => [s.songId, s]));
  const playable = playableSongIds(playlist, new Set(songs.filter((s) => s.playable).map((s) => s.songId)));
  const active = player.playlistId === playlist.id;
  const cover = playlistCover(playlist, thumbnails);
  const last = playlist.songIds.length - 1;
  const needing = loadedSaves === null ? [] : songsNeedingSaves(playlist, playable, saves);

  function remove() {
    if (!window.confirm(`Delete the playlist "${playlist!.name}"? Its songs stay in your library.`)) return;
    if (active) player.stop();
    playlistsApi.remove(playlist!.id);
    onDeleted();
  }

  return (
    <div className="playlist-page">
      <div className="playlist-page__head">
        <div className="playlist-page__cover">
          {cover ? (
            <Thumb src={cover} />
          ) : (
            <span className="playlist-page__placeholder">
              <PlaylistIcon />
            </span>
          )}
        </div>
        <div className="playlist-page__side">
          <span className="playlist-page__kind">Playlist</span>
          <PlaylistTitleEditor
            name={playlist.name}
            editing={renaming}
            onStartEdit={() => setRenaming(true)}
            onCommit={(name) => playlistsApi.rename(playlist.id, name)}
            onDone={() => setRenaming(false)}
          />
          <span className="playlist-page__meta">{countText(playlist.songIds.length)}</span>
          {active && player.upNext.length > 0 && (
            <div className="playlist-page__queue">
              <Label className="playlist-page__queue-list">{`Up next: ${player.upNext.map((id) => byId.get(id)?.name ?? MISSING_SONG_TEXT).join(", ")}`}</Label>
              <Button variant="bare" onClick={player.clearQueue}>
                Clear queue
              </Button>
            </div>
          )}
          <div className="playlist-page__actions">
            <Button variant="accent" disabled={playable.length === 0} onClick={() => player.start(playlist, playable)}>
              <PlayIcon weight="fill" />
              Play
            </Button>
            <Button
              variant="icon"
              aria-label={`Repeat ${player.repeat}`}
              title={`Repeat ${player.repeat}`}
              aria-pressed={player.repeat !== "off"}
              active={player.repeat !== "off"}
              onClick={player.toggleRepeat}
            >
              {player.repeat === "one" ? <RepeatOnceIcon weight="fill" /> : <RepeatIcon weight="fill" />}
            </Button>
            <Button
              variant="icon"
              aria-label="Shuffle"
              title="Shuffle"
              aria-pressed={playlist.shuffle}
              active={playlist.shuffle}
              onClick={() => playlistsApi.setShuffle(playlist.id, !playlist.shuffle)}
            >
              <ShuffleIcon weight="fill" />
            </Button>
            {active && (
              <>
                <Button variant="icon" aria-label="Previous song" title="Previous song" disabled={!player.hasPrevious} onClick={player.previous}>
                  <SkipBackIcon weight="fill" />
                </Button>
                <Button variant="icon" aria-label="Next song" title="Next song" disabled={!player.hasNext} onClick={player.next}>
                  <SkipForwardIcon weight="fill" />
                </Button>
                <Button variant="icon" aria-label="Stop playlist" title="Stop playlist" onClick={player.stop}>
                  <StopIcon weight="fill" />
                </Button>
              </>
            )}
            <Button onClick={() => setAdding(true)}>
              <PlusIcon weight="regular" />
              Add songs
            </Button>
            <Button variant="icon" aria-label="Rename playlist" title="Rename playlist" onClick={() => setRenaming(true)}>
              <PencilSimpleIcon weight="fill" />
            </Button>
            <Button variant="icon" danger aria-label="Delete playlist" title="Delete playlist" onClick={remove}>
              <TrashIcon weight="fill" />
            </Button>
          </div>
        </div>
      </div>
      {needing.length > 0 && (
        <div className="playlist-page__warning" role="status">
          <Label className="playlist-page__warning-text">{needText(needing.length)}</Label>
          <Button variant="accent" onClick={() => void player.generate(playlist, playable)}>
            {GENERATE_SAVES_LABEL}
          </Button>
        </div>
      )}
      <div className="playlist-page__list" role="table" aria-label="Songs">
        {playlist.songIds.map((songId, index) => {
          const song = byId.get(songId);
          const playing = active && player.nowPlayingSongId === songId;
          const songSaves = savesOfSong(saves, songId);
          const shownSave = usableSave(playlist, songId, saves)?.path ?? "";
          const needsSave = loadedSaves !== null && !!song?.playable && songSaves.length === 0;
          return (
            <div key={songId} role="row" className={`playlist-row${playing ? " playlist-row--playing" : ""}`} aria-current={playing || undefined}>
              <span className="playlist-row__number">{index + 1}</span>
              <Button
                variant="bare"
                className="playlist-row__play"
                disabled={!song?.playable}
                aria-label={song ? `Play ${song.name}` : MISSING_SONG_TEXT}
                onClick={() => player.start(playlist, playable, songId)}
              >
                <span className="playlist-row__image">
                  <Thumb src={thumbnails[songId] ?? null} />
                </span>
                <Label className="playlist-row__name">{song ? song.name : MISSING_SONG_TEXT}</Label>
              </Button>
              {songSaves.length > 0 ? (
                <Select
                  className="playlist-row__save"
                  aria-label={`Save for ${song?.name ?? "song"}`}
                  value={shownSave}
                  onChange={(e) => playlistsApi.setSongSave(playlist.id, songId, e.target.value)}
                >
                  {songSaves.map((save) => (
                    <option key={save.path} value={save.path}>
                      {saveLabel(save.filename)}
                    </option>
                  ))}
                </Select>
              ) : (
                needsSave && <Label className="playlist-row__save playlist-row__save--missing">{NEEDS_SAVE_TEXT}</Label>
              )}
              {active && (
                <>
                  <Button
                    variant="icon"
                    subtle
                    aria-label={`Play ${song?.name ?? "song"} next`}
                    title="Play next"
                    disabled={!song?.playable || needsSave}
                    onClick={() => player.playNext(songId)}
                  >
                    <ArrowBendDownRightIcon weight="fill" />
                  </Button>
                  <Button
                    variant="icon"
                    subtle
                    aria-label={`Add ${song?.name ?? "song"} to the queue`}
                    title="Add to queue"
                    disabled={!song?.playable || needsSave}
                    onClick={() => player.addToQueue(songId)}
                  >
                    <ListPlusIcon weight="fill" />
                  </Button>
                </>
              )}
              <Button
                variant="icon"
                subtle
                aria-label={`Move ${song?.name ?? "song"} up`}
                title="Move up"
                disabled={index === 0}
                onClick={() => playlistsApi.moveSong(playlist.id, index, index - 1)}
              >
                <ArrowUpIcon weight="fill" />
              </Button>
              <Button
                variant="icon"
                subtle
                aria-label={`Move ${song?.name ?? "song"} down`}
                title="Move down"
                disabled={index === last}
                onClick={() => playlistsApi.moveSong(playlist.id, index, index + 1)}
              >
                <ArrowDownIcon weight="fill" />
              </Button>
              <Button
                variant="icon"
                subtle
                aria-label={`Remove ${song?.name ?? "song"} from the playlist`}
                title="Remove from playlist"
                onClick={() => playlistsApi.removeSong(playlist.id, songId)}
              >
                <XIcon weight="regular" />
              </Button>
            </div>
          );
        })}
        {playlist.songIds.length === 0 && <Label className="playlist-page__empty">{EMPTY_TEXT}</Label>}
      </div>
      {adding && (
        <AddSongsDialog
          songs={songs}
          alreadyIn={playlist.songIds}
          onAdd={(ids) => void addToPlaylist(playlist.id, ids)}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}
