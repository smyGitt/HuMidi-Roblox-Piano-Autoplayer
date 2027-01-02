import { useState } from "react";
import { MusicNoteIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";

interface FolderRowProps {
  number: number;
  name: string;
  count: number;
  thumbnail: string | null;
  onOpen: () => void;
}

export function FolderRow({ number, name, count, thumbnail, onOpen }: FolderRowProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const shown = thumbnail && thumbnail !== failedSrc ? thumbnail : null;

  return (
    <Button
      variant="bare"
      className="folder-row"
      onClick={onOpen}
      aria-label={`${name}, ${count} ${count === 1 ? "save" : "saves"}`}
      title={name}
    >
      <span className="folder-row__number">{number}</span>
      <span className="folder-row__image">
        {shown ? (
          <img src={shown} alt="" onError={() => setFailedSrc(shown)} />
        ) : (
          <span className="folder-row__placeholder">
            <MusicNoteIcon weight="fill" />
          </span>
        )}
      </span>
      <span className="folder-row__text">
        <Label className="folder-row__name">{name}</Label>
        <Label className="folder-row__subtitle">{`${count} ${count === 1 ? "save" : "saves"}`}</Label>
      </span>
    </Button>
  );
}
