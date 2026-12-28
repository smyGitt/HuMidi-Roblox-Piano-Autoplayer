import { useEffect, useRef, useState } from "react";
import {
  FloppyDiskIcon,
  FolderOpenIcon,
  MusicNoteIcon,
  XSquareIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { checkSaveName, isTauri } from "../lib/tauri";
import { useOpenMidiFile } from "../lib/useOpenMidiFile";
import { defaultSaveName } from "../lib/saveName";
import { SaveDialog } from "../dialogs/SaveDialog";
import { SavingDialog } from "../dialogs/SavingDialog";
import { SongImageFailedDialog } from "../dialogs/SongImageFailedDialog";
import { Label } from "./Label";
import { useAppSettings } from "../state/AppSettingsContext";
import { useSongImage } from "../state/SongImageContext";
import { LoadedParts } from "../pages/playback/LoadedParts";

interface FileHeaderProps {
  onEditTrackSelection?: () => void;
}

export function FileHeader({ onEditTrackSelection }: FileHeaderProps) {
  const engine = usePlaybackEngine();
  const rootRef = useRef<HTMLDivElement>(null);
  const [partsOpen, setPartsOpen] = useState(false);
  const showParts = onEditTrackSelection !== undefined && partsOpen;

  function closeParts() {
    setPartsOpen(false);
  }

  useEffect(() => {
    if (!showParts) return;
    const closeOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) closeParts();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeParts();
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [showParts]);
  const { allowOverwriteSaves } = useAppSettings();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDialogName, setSaveDialogName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const songImage = useSongImage();
  const openFile = useOpenMidiFile();
  const image = songImage.image;
  const meta = engine.fileName ? `${engine.parts.length} track(s)` : "";

  function openSaveDialog() {
    setSaveDialogName(defaultSaveName(engine.fileName));
    setSaveError(null);
    setSaveDialogOpen(true);
  }

  async function handleSave(name: string) {
    let finalName = name;
    if (isTauri()) {
      try {
        finalName = await checkSaveName(name, allowOverwriteSaves);
      } catch (e) {
        setSaveError(String(e));
        return;
      }
    }
    setSaveDialogOpen(false);
    const result = await engine.save(finalName, allowOverwriteSaves);
    if ("error" in result) {
      setSaveDialogName(finalName);
      setSaveError(result.error);
      setSaveDialogOpen(true);
    }
  }

  return (
    <div ref={rootRef} className={`file-header${onEditTrackSelection ? " file-header--expandable" : ""}`}>
      {image && (
        <div className="file-header__backdrop" aria-hidden="true">
          <img className="file-header__backdrop-image" src={image} alt="" onError={songImage.clearImage} />
        </div>
      )}
      <Button
        variant="bare"
        className="file-header__tile"
        onClick={() => void songImage.choose()}
        disabled={!songImage.canChoose}
        aria-label="Choose song image"
        title="Choose song image"
      >
        {image ? (
          <img
            className="file-header__image"
            src={image}
            alt=""
            onError={songImage.clearImage}
          />
        ) : (
          <MusicNoteIcon weight="fill" />
        )}
      </Button>
      <div className="file-header__main">
        <div className="file-header__info">
          <Label className="file-header__name" slide>
            {engine.fileName || "No file loaded"}
          </Label>
          {meta && !onEditTrackSelection && <Label className="file-header__meta">{meta}</Label>}
        </div>
        {onEditTrackSelection && (
          <div className="file-header__buttons">
            <Button
              variant="item"
              className="file-header__parts-button"
              onClick={() => (partsOpen ? closeParts() : setPartsOpen(true))}
              aria-expanded={showParts}
              aria-controls="file-header-parts"
            >
              <MusicNoteIcon weight="fill" />
              {engine.fileName ? `Show parts (${engine.parts.length})` : "Show parts"}
            </Button>
          </div>
        )}
      </div>
      <div className="file-header__actions">
        <Button
          variant="icon"
          subtle
          glow
          size="md"
          onClick={openFile}
          aria-label="Open file"
          title="Open file"
        >
          <FolderOpenIcon weight="fill" />
        </Button>
        <Button
          variant="icon"
          subtle
          glow
          size="md"
          onClick={openSaveDialog}
          disabled={!engine.hasCompiledNotes}
          aria-label="Save playback"
          title="Save playback"
        >
          <FloppyDiskIcon weight="fill" />
        </Button>
        <Button
          variant="icon"
          subtle
          glow
          size="md"
          onClick={() => void engine.clearSong()}
          aria-label="Clear"
        >
          <XSquareIcon weight="fill" />
        </Button>
      </div>
      {showParts && (
        <div id="file-header-parts" className="file-header__dropdown" role="region" aria-label="Loaded parts">
          <LoadedParts
            parts={engine.parts}
            pedalCount={engine.pedalIntervals.length}
            editEnabled={engine.tracks.length > 0}
            onEditSelection={() => {
              closeParts();
              onEditTrackSelection();
            }}
          />
        </div>
      )}
      {saveDialogOpen && (
        <SaveDialog
          initialName={saveDialogName}
          error={saveError}
          onCancel={() => setSaveDialogOpen(false)}
          onSave={(name) => void handleSave(name)}
        />
      )}
      {engine.isSaving && <SavingDialog />}
      {songImage.error && (
        <SongImageFailedDialog
          message={songImage.error}
          onDismiss={songImage.dismissError}
        />
      )}
    </div>
  );
}
