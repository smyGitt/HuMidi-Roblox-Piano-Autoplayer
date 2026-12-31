import { useRef, useState } from "react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { CheckIcon, FolderOpenIcon, MusicNoteIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { Label } from "./Label";
import { TextInput } from "./Field";
import { ThumbnailCropDialog } from "../dialogs/ThumbnailCropDialog";
import { SongImageFailedDialog } from "../dialogs/SongImageFailedDialog";
import { IMAGE_EXTENSIONS } from "../lib/imageExtensions";
import { isTauri, readImageDataUrl } from "../lib/tauri";

export const DEFAULT_SONG_TITLE = "Song title";

interface EmptySongHeaderProps {
  title: string;
  image: string | null;
  onTitleChange: (title: string) => void;
  onImageChange: (dataUrl: string) => void;
}

export function EmptySongHeader({ title, image, onTitleChange, onImageChange }: EmptySongHeaderProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);

  function startEditing() {
    cancelled.current = false;
    setDraft(title);
    setEditing(true);
  }

  function commit() {
    if (cancelled.current) return;
    onTitleChange(draft.trim());
    setEditing(false);
  }

  function cancel() {
    cancelled.current = true;
    setEditing(false);
  }

  async function chooseImage() {
    if (!isTauri()) return;
    const picked = await openDialog({ multiple: false, filters: [{ name: "Images", extensions: IMAGE_EXTENSIONS }] });
    if (!picked || typeof picked !== "string") return;
    try {
      setCropSource(await readImageDataUrl(picked));
    } catch (e) {
      setError(`Could not change the song image: ${String(e)}`);
    }
  }

  return (
    <div className="file-header file-header--empty">
      {image && (
        <div className="file-header__backdrop" aria-hidden="true">
          <img className="file-header__backdrop-image" src={image} alt="" />
        </div>
      )}
      <Button
        variant="bare"
        className="file-header__tile file-header__tile--picker"
        onClick={() => void chooseImage()}
        aria-label="Choose song image"
        title="Choose song image"
      >
        {image ? <img className="file-header__image" src={image} alt="" /> : <MusicNoteIcon weight="fill" />}
        <span className="file-header__tile-overlay" aria-hidden="true">
          <FolderOpenIcon weight="fill" />
        </span>
      </Button>
      <div className="file-header__main">
        <div className="file-header__info">
          {editing ? (
            <div className="file-header__title-edit">
              <TextInput
                aria-label="Song title"
                className="file-header__title-input"
                autoFocus
                placeholder={DEFAULT_SONG_TITLE}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commit();
                  if (e.key === "Escape") cancel();
                }}
              />
              <Button
                variant="icon"
                subtle
                glow
                size="md"
                aria-label="Save title"
                title="Save title"
                onMouseDown={(e) => e.preventDefault()}
                onClick={commit}
              >
                <CheckIcon weight="fill" />
              </Button>
            </div>
          ) : (
            <Button
              variant="bare"
              className="file-header__title-button"
              onClick={startEditing}
              aria-label="Edit song title"
              title="Edit song title"
            >
              <Label className="file-header__name" slide>
                {title || DEFAULT_SONG_TITLE}
              </Label>
            </Button>
          )}
        </div>
      </div>
      {cropSource && (
        <ThumbnailCropDialog
          source={cropSource}
          onConfirm={(dataUrl) => {
            setCropSource(null);
            onImageChange(dataUrl);
          }}
          onCancel={() => setCropSource(null)}
        />
      )}
      {error && <SongImageFailedDialog message={error} onDismiss={() => setError(null)} />}
    </div>
  );
}
