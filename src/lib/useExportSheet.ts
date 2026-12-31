import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { usePlaybackConfig } from "../state/PlaybackConfigContext";
import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { useLog } from "../state/LogContext";
import { isTauri, notesToSheet, writeTextFile } from "./tauri";

const MIDI_EXTENSION = /\.midi?$/i;
const SHEET_FILE_EXTENSION = "txt";
const DEFAULT_SHEET_FILE_NAME = "sheet";

/**
 * Exports the loaded song as a Virtual Piano text sheet: the same steps as the Translator page's export
 * (notes to sheet text, a save dialog, then writing the file), with no new backend commands.
 */
export function useExportSheet() {
  const engine = usePlaybackEngine();
  const { config } = usePlaybackConfig();
  const { appendLog } = useLog();
  const canExport = isTauri() && engine.finalNotes.length > 0;

  async function exportSheet() {
    if (!canExport) return;
    try {
      const sheet = await notesToSheet(
        engine.finalNotes,
        config.use_88_key_layout,
        engine.tempoEvents,
        engine.timeSignatures,
      );
      const baseName = engine.fileName.replace(MIDI_EXTENSION, "") || DEFAULT_SHEET_FILE_NAME;
      const path = await saveDialog({
        defaultPath: `${baseName}.${SHEET_FILE_EXTENSION}`,
        filters: [{ name: "Text", extensions: [SHEET_FILE_EXTENSION] }],
      });
      if (typeof path !== "string") return;
      await writeTextFile(path, sheet);
      appendLog(`Exported sheet to ${path}`);
    } catch (e) {
      appendLog(`Export failed: ${String(e)}`);
    }
  }

  return { canExport, exportSheet };
}
