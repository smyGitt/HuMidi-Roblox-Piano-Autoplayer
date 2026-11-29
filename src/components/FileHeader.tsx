import { useState } from "react";
import {
  FloppyDiskIcon,
  FolderOpenIcon,
  MusicNoteIcon,
  TrashIcon,
  XSquareIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { checkSaveName, isTauri } from "../lib/tauri";
import { defaultSaveName } from "../lib/saveName";
import { SaveDialog } from "../dialogs/SaveDialog";
import { SavingDialog } from "../dialogs/SavingDialog";
import { SongImageFailedDialog } from "../dialogs/SongImageFailedDialog";
import { pickMidiFile } from "../lib/pickMidiFile";
import { Label } from "./Label";
import { useAppSettings } from "../state/AppSettingsContext";
import { useSongImage } from "../state/SongImageContext";

export function FileHeader() {
  const engine = usePlaybackEngine();
  const { allowOverwriteSaves } = useAppSettings();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDialogName, setSaveDialogName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const songImage = useSongImage();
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

  function handleReplace() {
    if (isTauri()) {
      void engine.openFileBrowser();
      return;
    }
    pickMidiFile((name) => void engine.loadFile(name, name));
  }

  return (
    <div className={image ? "file-header file-header--cover" : "file-header"}>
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
      <div className="file-header__info">
        <Label className="file-header__name" slide>
          {engine.fileName || "No file loaded"}
        </Label>
        {meta && <Label className="file-header__meta">{meta}</Label>}
      </div>
      <div className="file-header__actions">
        {image && (
          <Button
            variant="icon"
            subtle
            glow
            size="md"
            onClick={() => void songImage.remove()}
            aria-label="Remove song image"
            title="Remove song image"
          >
            <TrashIcon weight="fill" />
          </Button>
        )}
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
          onClick={handleReplace}
          aria-label="Replace"
        >
          <FolderOpenIcon weight="fill" />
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
