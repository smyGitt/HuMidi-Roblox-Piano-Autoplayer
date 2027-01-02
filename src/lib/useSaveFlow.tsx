import { useState, type ReactNode } from "react";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { useAppSettings } from "../state/AppSettingsContext";
import { checkSaveName, isTauri } from "./tauri";
import { defaultSaveName } from "./saveName";
import { SaveDialog } from "../dialogs/SaveDialog";
import { SavingDialog } from "../dialogs/SavingDialog";

/** The "save playback" flow: opening the name dialog, validating the name and saving. */
export function useSaveFlow(): { openSaveDialog: () => void; dialogs: ReactNode } {
  const engine = usePlaybackEngine();
  const { allowOverwriteSaves } = useAppSettings();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [saveDialogName, setSaveDialogName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);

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

  const dialogs = (
    <>
      {saveDialogOpen && (
        <SaveDialog
          initialName={saveDialogName}
          error={saveError}
          onCancel={() => setSaveDialogOpen(false)}
          onSave={(name) => void handleSave(name)}
        />
      )}
      {engine.isSaving && <SavingDialog />}
    </>
  );
  return { openSaveDialog, dialogs };
}
