import { useEffect, useRef, useState } from "react";
import {
  FloppyDiskIcon,
  FolderOpenIcon,
  MusicNoteIcon,
  XSquareIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { useOpenMidiFile } from "../lib/useOpenMidiFile";
import { useSaveFlow } from "../lib/useSaveFlow";
import { SongImageFailedDialog } from "../dialogs/SongImageFailedDialog";
import { Label } from "./Label";
import { useSongImage } from "../state/SongImageContext";
import { LoadedParts } from "../pages/playback/LoadedParts";
import { useAppSettings } from "../state/AppSettingsContext";
import { displayMidiName } from "../lib/midiName";

interface FileHeaderProps {
  onEditTrackSelection?: () => void;
  /** Song block that sits in the main window's content (no header chrome or actions). */
  content?: boolean;
}

export function FileHeader({ onEditTrackSelection, content }: FileHeaderProps) {
  const engine = usePlaybackEngine();
  const { hideMidiExtension } = useAppSettings();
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
  const { openSaveDialog, dialogs: saveDialogs } = useSaveFlow();
  const songImage = useSongImage();
  const openFile = useOpenMidiFile();
  const image = songImage.image;
  const meta = engine.fileName ? `${engine.parts.length} track(s)` : "";

  if (content) {
    if (!engine.fileName) return null;
    // The loaded song as the top of the main card: the old header's look, without its action icons.
    return (
      <div className="file-header">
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
            <img className="file-header__image" src={image} alt="" onError={songImage.clearImage} />
          ) : (
            <MusicNoteIcon weight="fill" />
          )}
        </Button>
        <div className="file-header__main">
          <div className="file-header__info">
            <Label className="file-header__name" slide>
              {displayMidiName(engine.fileName, hideMidiExtension)}
            </Label>
            {meta && <Label className="file-header__meta">{meta}</Label>}
          </div>
        </div>
        {songImage.error && (
          <SongImageFailedDialog message={songImage.error} onDismiss={songImage.dismissError} />
        )}
      </div>
    );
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
            {displayMidiName(engine.fileName, hideMidiExtension) || "No file loaded"}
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
          <XSquareIcon weight="regular" />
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
      {saveDialogs}
      {songImage.error && (
        <SongImageFailedDialog
          message={songImage.error}
          onDismiss={songImage.dismissError}
        />
      )}
    </div>
  );
}
