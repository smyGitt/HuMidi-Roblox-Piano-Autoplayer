import { CopySimpleIcon, FloppyDiskIcon } from "@phosphor-icons/react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { useLog } from "../../state/LogContext";
import { createTextSheetSong, setSongThumbnailFromPngDataUrl, isTauri, translateSheetToNotes, notesToSheet, writeTextFile } from "../../lib/tauri";
import { Button } from "../../components/Button";
import { TabPage } from "../../components/TabPage";
import { NumberInput, Select, TextArea } from "../../components/Field";
import { DEFAULT_SONG_TITLE } from "../../components/EmptySongHeader";
import { usePersistedState } from "../../state/usePersistedState";
import { parseBoolean, parseNumberInRange, parseOneOf, parseString } from "../../state/persistedParsers";

const FORMATS: readonly string[] = ["Virtual Piano"];
const DEFAULT_BPM = 120;
const MIN_BPM = 20;
const MAX_BPM = 400;
const DEFAULT_SHEET_FILE_NAME = "sheet";
const SHEET_FILE_EXTENSION = "txt";
const MIDI_EXTENSION = /\.midi?$/i;
const MODES = ["Import", "Export"] as const;

type SaveResult = { path: string } | { error: string };

function FormatSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="translator-tab__format">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {FORMATS.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </Select>
    </div>
  );
}

interface ImportedSheet {
  text: string;
  bpm: number;
}

export function TranslatorTab({
  forceImport = false,
  songTitle = "",
  songImage = null,
  onSongSaved,
}: {
  forceImport?: boolean;
  songTitle?: string;
  songImage?: string | null;
  onSongSaved?: (songId: string) => void;
} = {}) {
  const [storedMode, setStoredMode] = usePersistedState<"import" | "export">("ui_translator_mode", "import", {
    parse: parseOneOf(["import", "export"] as const),
  });
  const mode = forceImport ? "import" : storedMode;
  const setMode = (next: "import" | "export") => {
    setStoredMode(next);
  };
  const [format, setFormat] = usePersistedState("ui_translator_format", FORMATS[0], { parse: parseOneOf(FORMATS) });
  const [importText, setImportText] = usePersistedState("ui_translator_import_text", "", { parse: parseString });
  const [bpm, setBpm] = usePersistedState("ui_translator_bpm", DEFAULT_BPM, {
    parse: parseNumberInRange(MIN_BPM, MAX_BPM),
  });
  const [humanize, setHumanize] = usePersistedState("ui_translator_humanize", false, { parse: parseBoolean });
  const [exportText, setExportText] = useState("");
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [imported, setImported] = useState<ImportedSheet | null>(null);
  const [librarySaving, setLibrarySaving] = useState(false);
  const [libraryStatus, setLibraryStatus] = useState<string | null>(null);
  const { config } = usePlaybackConfig();
  const engine = usePlaybackEngine();
  const { appendLog } = useLog();

  async function submitSheet() {
    if (!isTauri()) return;
    try {
      const notes = await translateSheetToNotes(importText, bpm, config.use_88_key_layout);
      appendLog(`Translated sheet: ${notes.length} notes successful`);
      await engine.loadTranslatedSheet(importText, bpm);
      setImported({ text: importText, bpm });
      setLibraryStatus(null);
    } catch (e) {
      appendLog(`Failed to translate sheet: ${String(e)}`);
    }
  }

  async function saveToLibrary() {
    if (!imported || librarySaving) return;
    setLibrarySaving(true);
    try {
      const folder = await createTextSheetSong(songTitle.trim() || DEFAULT_SONG_TITLE, imported.text, imported.bpm);
      if (songImage) {
        await setSongThumbnailFromPngDataUrl(folder.song_id, songImage).catch((e) =>
          appendLog(`Failed to set the song image: ${String(e)}`),
        );
      }
      engine.setSheetSongId(folder.song_id);
      engine.refreshLibrary();
      appendLog(`Saved "${folder.name}" to the library`);
      setLibraryStatus(`Saved to the library as ${folder.name}.`);
      setImported(null);
      onSongSaved?.(folder.song_id);
    } catch (e) {
      setLibraryStatus(`Failed to save to the library: ${String(e)}`);
    } finally {
      setLibrarySaving(false);
    }
  }

  async function generateSheet() {
    if (!isTauri()) {
      setExportStatus("Not available outside the desktop app.");
      return;
    }
    if (engine.finalNotes.length === 0) {
      setExportStatus("Please load a MIDI file first");
      return;
    }
    try {
      const sheet = await notesToSheet(
        engine.finalNotes,
        config.use_88_key_layout,
        engine.tempoEvents,
        engine.timeSignatures,
      );
      setExportText(sheet);
      const lineCount = sheet.trim() ? sheet.trim().split("\n").length : 0;
      setExportStatus(`Generated ${lineCount} line(s).`);
    } catch (e) {
      setExportStatus(`Failed: ${String(e)}`);
    }
  }

  async function saveSheet(text: string): Promise<SaveResult | null> {
    const baseName = engine.fileName.replace(MIDI_EXTENSION, "") || DEFAULT_SHEET_FILE_NAME;
    try {
      const path = await saveDialog({
        defaultPath: `${baseName}.${SHEET_FILE_EXTENSION}`,
        filters: [{ name: "Text", extensions: [SHEET_FILE_EXTENSION] }],
      });
      if (typeof path !== "string") return null;
      await writeTextFile(path, text);
      return { path };
    } catch (e) {
      return { error: String(e) };
    }
  }

  async function saveGeneratedSheet() {
    const result = await saveSheet(exportText);
    if (!result) return;
    setExportStatus("path" in result ? `Saved to ${result.path}` : `Failed to save: ${result.error}`);
  }

  async function saveImportedSheet() {
    const result = await saveSheet(importText);
    if (!result) return;
    appendLog("path" in result ? `Saved sheet to ${result.path}` : `Failed to save sheet: ${result.error}`);
  }

  return (
    <div className="translator-tab">
      <TabPage
        tabs={MODES}
        hideTabs={forceImport}
        active={mode === "import" ? 0 : 1}
        onChange={(i) => setMode(i === 0 ? "import" : "export")}
      >
      {mode === "import" ? (
        <div className="translator-tab__workspace">
          <TextArea
            className="translator-tab__textarea"
            placeholder="Paste a sheet here..."
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className="translator-tab__action-bar translator-tab__action-bar--groups">
            <div className="translator-tab__group">
              <FormatSelect value={format} onChange={setFormat} />
              <label className="translator-tab__bpm">
                BPM
                <NumberInput
                  min={MIN_BPM}
                  max={MAX_BPM}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                />
              </label>
              <ToggleSwitch checked={humanize} onChange={setHumanize} label="Humanize" />
            </div>
            <div className="translator-tab__group">
              <Button glow disabled={!importText.trim()} onClick={submitSheet}>
                Submit
              </Button>
              <Button
                glow
                size="sm"
                disabled={!importText.trim()}
                onClick={saveImportedSheet}
                aria-label="Save sheet"
                title="Save sheet"
              >
                <FloppyDiskIcon weight="fill" />
              </Button>
            </div>
          </div>
          {imported && (
            <div className="translator-tab__action-bar translator-tab__action-bar--groups translator-tab__library-bar">
              <div className="translator-tab__group">
                <Button glow disabled={librarySaving} onClick={saveToLibrary}>
                  Save to library
                </Button>
              </div>
            </div>
          )}
          {libraryStatus && <span className="translator-tab__status">{libraryStatus}</span>}
        </div>
      ) : (
        <div className="translator-tab__workspace">
          <TextArea className="translator-tab__textarea" readOnly value={exportText} />
          <div className="translator-tab__action-bar">
            <FormatSelect value={format} onChange={setFormat} />
            <Button variant="accent" onClick={generateSheet}>
              Generate Sheet
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={!exportText}
              onClick={() => navigator.clipboard.writeText(exportText)}
              aria-label="Copy"
              title="Copy"
            >
              <CopySimpleIcon weight="fill" />
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={!exportText}
              onClick={saveGeneratedSheet}
              aria-label="Save sheet"
              title="Save sheet"
            >
              <FloppyDiskIcon weight="fill" />
            </Button>
            {exportStatus && <span className="translator-tab__status">{exportStatus}</span>}
          </div>
        </div>
      )}
      </TabPage>
    </div>
  );
}
