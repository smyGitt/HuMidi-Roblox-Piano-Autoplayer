import { useState } from "react";
import { FloppyDiskIcon, FolderOpenIcon, XSquareIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { PlaylistCover } from "./PlaylistCover";
import { homeOf } from "../lib/playlist";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { usePlaylist } from "../state/PlaylistContext";
import { checkSaveName, isTauri } from "../lib/tauri";
import { defaultSaveName } from "../lib/saveName";
import { SaveDialog } from "../dialogs/SaveDialog";
import { SavingDialog } from "../dialogs/SavingDialog";
import { pickMidiFile } from "../lib/pickMidiFile";
import { Label } from "./Label";
import { ToolDrawer } from "./ToolDrawer";
import { SongSettingsButton } from "./SongSettingsButton";

export function FileHeader() {
  const engine = usePlaybackEngine();
  const playlist = usePlaylist();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDialogName, setSaveDialogName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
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
        finalName = await checkSaveName(name);
      } catch (e) {
        setSaveError(String(e));
        return;
      }
    }
    setSaveDialogOpen(false);
    const result = await engine.save(finalName);
    if ("error" in result) {
      setSaveDialogName(finalName);
      setSaveError(result.error);
      setSaveDialogOpen(true);
    }
  }

  function handleReplace() {
    if (isTauri()) {
      void engine.openFileBrowser().then((files) => {
        if (files.length > 0) playlist.queueFiles(files);
      });
      return;
    }
    pickMidiFile((name) => void engine.loadFile(name, name));
  }

  return (
    <div className="file-header">
      <div className="file-header__tile">
        <PlaylistCover cover={homeOf(playlist.playlists, engine.midiFilePath)?.cover} />
      </div>
      <div className="file-header__info">
        <Label className="file-header__name" slide>{engine.fileName || "No file loaded"}</Label>
        {meta && <Label className="file-header__meta">{meta}</Label>}
      </div>
      <ToolDrawer
        hidden={
          <>
            {/* The visualizer puts its sheet and velocity toggles here. */}
            <span id="page-toolbar" className="file-header__tools" />
            <Button
              variant="icon"
              subtle
              size="sm"
              onClick={openSaveDialog}
              disabled={!engine.hasCompiledNotes}
              aria-label="Save playback"
              title="Save playback"
            >
              <FloppyDiskIcon weight="fill" />
            </Button>
            <SongSettingsButton path={engine.midiFilePath} />
          </>
        }
      >
        <Button variant="icon" subtle size="sm" onClick={handleReplace} aria-label="Replace">
          <FolderOpenIcon weight="fill" />
        </Button>
        <Button variant="icon" subtle size="sm" onClick={() => {
          playlist.clearQueued();
          void engine.clearSong();
        }} aria-label="Clear">
          <XSquareIcon weight="fill" />
        </Button>
      </ToolDrawer>
      {saveDialogOpen && (
        <SaveDialog
          initialName={saveDialogName}
          error={saveError}
          onCancel={() => setSaveDialogOpen(false)}
          onSave={(name) => void handleSave(name)}
        />
      )}
      {engine.isSaving && <SavingDialog />}
    </div>
  );
}
