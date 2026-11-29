import { useState, type PointerEvent } from "react";
import { MusicNoteIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { CENTER_LIGHT, pointerLight, pointerTilt } from "../../lib/pointerLight";

interface FolderTileProps {
  name: string;
  count: number;
  thumbnail: string | null;
  onOpen: () => void;
}

function setLight(element: HTMLElement, light: { x: number; y: number }) {
  const tilt = pointerTilt(light);
  element.style.setProperty("--light-x", `${light.x}%`);
  element.style.setProperty("--light-y", `${light.y}%`);
  element.style.setProperty("--tilt-x", `${tilt.x}deg`);
  element.style.setProperty("--tilt-y", `${tilt.y}deg`);
}

export function FolderTile({ name, count, thumbnail, onOpen }: FolderTileProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = thumbnail && thumbnail !== failedSrc ? thumbnail : null;

  function follow(event: PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setLight(event.currentTarget, pointerLight(rect, event.clientX, event.clientY));
  }

  return (
    <Button
      variant="bare"
      className="folder-tile"
      onClick={onOpen}
      onPointerMove={follow}
      onPointerLeave={(event) => setLight(event.currentTarget, CENTER_LIGHT)}
      aria-label={`${name}, ${count} ${count === 1 ? "save" : "saves"}`}
      title={name}
    >
      {shown ? (
        <img className="folder-tile__image" src={shown} alt="" onError={() => setFailedSrc(shown)} />
      ) : (
        <span className="folder-tile__placeholder">
          <MusicNoteIcon weight="fill" />
        </span>
      )}
      <span className="folder-tile__gloss" />
      <span className="folder-tile__light" />
      <Label className="folder-tile__name">{name}</Label>
      <span className="folder-tile__count">{count}</span>
    </Button>
  );
}
