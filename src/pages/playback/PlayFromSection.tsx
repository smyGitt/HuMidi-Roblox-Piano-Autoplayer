import { useState } from "react";
import { DotsSixVerticalIcon, ShuffleIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { moveItem } from "./playFrom";
import type { SavedSong } from "./SavedSongsPanel";

interface PlayFromSectionProps {
  /** The checked saves, in the user's own order (never sorted). */
  saves: SavedSong[];
  shuffle: boolean;
  onShuffleChange: (shuffle: boolean) => void;
  onReorder: (paths: string[]) => void;
}

/** The saves the song plays from instead of its plain MIDI. Rows are dragged by the handle, or moved with the arrow keys on it. */
export function PlayFromSection({ saves, shuffle, onShuffleChange, onReorder }: PlayFromSectionProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const paths = saves.map((s) => s.filepath);

  // Without shuffle only the top row plays, so the others are dimmed (they stay usable).
  const notPlaying = (index: number) => !shuffle && saves.length > 1 && index > 0;

  function move(from: number, to: number) {
    const next = moveItem(paths, from, to);
    if (next !== paths) onReorder(next);
  }

  return (
    <div className="song-page__saves song-page__play-from" role="table" aria-label="Play Instead">
      <div className="song-page__section-head">
        <Label className="song-page__section-title">Play Instead</Label>
        <Button
          variant="icon"
          subtle
          size="md"
          className="song-page__shuffle"
          aria-label="Shuffle"
          aria-pressed={shuffle}
          title={shuffle ? "Shuffle: on" : "Shuffle: off"}
          onClick={() => onShuffleChange(!shuffle)}
        >
          <ShuffleIcon weight={shuffle ? "regular" : "thin"} />
        </Button>
      </div>
      <p className="song-page__section-note">
        Any saves marked as Play below will play when the play button is pressed above. Turn on shuffle to RANDOMLY choose between
        multiple saves, else only the first save will play.
      </p>
      {saves.length === 0 && <Label className="song-page__empty">No saves marked to play instead.</Label>}
      {saves.map((save, index) => (
        <div
          key={save.filepath}
          role="row"
          className={`play-from-row${dragIndex === index ? " play-from-row--dragging" : ""}${notPlaying(index) ? " play-from-row--muted" : ""}`}
          draggable
          onDragStart={(e) => {
            setDragIndex(index);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            if (dragIndex !== null) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragIndex !== null) move(dragIndex, index);
            setDragIndex(null);
          }}
          onDragEnd={() => setDragIndex(null)}
        >
          <Button
            variant="icon"
            subtle
            size="md"
            className="play-from-row__handle"
            aria-label={`Move ${save.saveName} (arrow keys up and down)`}
            title="Drag to reorder"
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") {
                e.preventDefault();
                move(index, index - 1);
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                move(index, index + 1);
              }
            }}
          >
            <DotsSixVerticalIcon />
          </Button>
          <span role="cell" className="play-from-row__number">
            {index + 1}
          </span>
          <span role="cell" className="play-from-row__name">
            <Label>{save.saveName}</Label>
          </span>
        </div>
      ))}
    </div>
  );
}
