import { useEffect, useRef } from "react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";

const RENAME_HINT = "Click to rename";

interface PlaylistTitleEditorProps {
  name: string;
  editing: boolean;
  onStartEdit: () => void;
  onCommit: (name: string) => void;
  onDone: () => void;
}

export function PlaylistTitleEditor({ name, editing, onStartEdit, onCommit, onDone }: PlaylistTitleEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const finished = useRef(false);

  useEffect(() => {
    if (!editing) return;
    finished.current = false;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function finish(commit: boolean) {
    if (finished.current) return;
    finished.current = true;
    const next = inputRef.current?.value.trim() ?? "";
    if (commit && next !== "") onCommit(next);
    onDone();
  }

  if (!editing) {
    return (
      <Button variant="bare" className="playlist-page__title-button" title={RENAME_HINT} onClick={onStartEdit}>
        <Label className="playlist-page__title">{name}</Label>
      </Button>
    );
  }

  return (
    <input
      ref={inputRef}
      type="text"
      className="field playlist-page__title-edit"
      aria-label="Playlist name"
      defaultValue={name}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(true);
        else if (e.key === "Escape") finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}
