import { useState } from "react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import { Checkbox, TextInput } from "../components/Field";
import { matchesQuery } from "../lib/songFilter";
import type { LibrarySong } from "../lib/useLibrarySongs";

const ADD_DIALOG_WIDTH = 480;
const NOTHING_TO_ADD_TEXT = "Every song in your library is already in this playlist.";
const NO_MATCH_TEXT = "No songs match your search.";

interface AddSongsDialogProps {
  songs: LibrarySong[];
  alreadyIn: string[];
  onAdd: (songIds: string[]) => void;
  onClose: () => void;
}

export function AddSongsDialog({ songs, alreadyIn, onAdd, onClose }: AddSongsDialogProps) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const candidates = songs.filter((s) => !alreadyIn.includes(s.songId));
  const shown = candidates.filter((s) => matchesQuery(s.name, query));

  function toggle(songId: string) {
    setPicked((current) => (current.includes(songId) ? current.filter((id) => id !== songId) : [...current, songId]));
  }

  function add() {
    onAdd(picked);
    onClose();
  }

  return (
    <Modal
      title="Add songs"
      onClose={onClose}
      hideClose
      width={ADD_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="accent" disabled={picked.length === 0} onClick={add}>
            {picked.length === 0 ? "Add" : `Add ${picked.length}`}
          </Button>
        </>
      }
    >
      <div className="add-songs">
        <TextInput aria-label="Search songs to add" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="add-songs__list" role="list">
          {shown.map((song) => (
            <label key={song.songId} className="add-songs__row" role="listitem">
              <Checkbox checked={picked.includes(song.songId)} onChange={() => toggle(song.songId)} aria-label={song.name} />
              <Label className="add-songs__name">{song.name}</Label>
            </label>
          ))}
          {candidates.length === 0 && <Label className="add-songs__empty">{NOTHING_TO_ADD_TEXT}</Label>}
          {candidates.length > 0 && shown.length === 0 && <Label className="add-songs__empty">{NO_MATCH_TEXT}</Label>}
        </div>
      </div>
    </Modal>
  );
}
