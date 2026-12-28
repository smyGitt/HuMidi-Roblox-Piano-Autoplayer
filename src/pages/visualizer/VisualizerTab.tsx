import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { foldPitch, getKeyRange } from "../../lib/keyRange";
import { activePitchesAt, buildNoteTimeline, pedalActiveAt } from "../../lib/noteTimeline";
import { useAppSettings } from "../../state/AppSettingsContext";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { buildKeyLayout } from "./keyLayout";
import { NoteCanvas } from "./NoteCanvas";
import { SheetView } from "./SheetView";
import { sheetMusicXml } from "../../lib/tauri";
import { PianoKeyboard } from "./PianoKeyboard";
import { VelocityLane } from "./VelocityLane";
import { Button } from "../../components/Button";
import { ChartBarIcon, MusicNotesIcon, PianoKeysIcon } from "@phosphor-icons/react";
import { createPortal } from "react-dom";

const LANE_KEY = "humidi.velocityLane";

function readLaneVisible(): boolean {
  try {
    return localStorage.getItem(LANE_KEY) !== "hidden";
  } catch {
    return true;
  }
}

export function VisualizerTab() {
  const { showTimeline, showPiano, showPianoPedal, visualizerHorizontal } = useAppSettings();
  const { config } = usePlaybackConfig();
  const engine = usePlaybackEngine();
  const live = useSyncExternalStore(engine.liveKeys.subscribe, engine.liveKeys.snapshot);
  const [dragTime, setDragTime] = useState<number | null>(null);

  const [showVelocity, setShowVelocity] = useState(readLaneVisible);

  function toggleVelocity() {
    const next = !showVelocity;
    setShowVelocity(next);
    try {
      localStorage.setItem(LANE_KEY, next ? "shown" : "hidden");
    } catch {
      // The choice just won't survive a restart.
    }
  }

  const [sheet, setSheet] = useState<string | null>(null);
  const [sheetStatus, setSheetStatus] = useState<string | null>(null);
  const midiPath = engine.midiFilePath;
  // A sheet belongs to one song.
  useEffect(() => {
    setSheet(null);
    setSheetStatus(null);
  }, [midiPath]);

  async function toggleSheet() {
    if (sheet !== null) {
      setSheet(null);
      return;
    }
    setSheetStatus("Converting with MuseScore...");
    try {
      setSheet(await sheetMusicXml(midiPath));
      setSheetStatus(null);
    } catch (e) {
      setSheetStatus(String(e));
    }
  }

  // The buttons live next to the song title, in the bottom bar.
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setToolbarSlot(document.getElementById("page-toolbar")), []);

  const sheetLabel = sheet === null ? "Show sheet" : "Show piano roll";
  const velocityLabel = showVelocity ? "Hide velocity" : "Show velocity";
  const toolbar = (
    <>
      <Button variant="icon" subtle size="sm" disabled={!midiPath} onClick={() => void toggleSheet()} title={sheetLabel} aria-label={sheetLabel}>
        {sheet === null ? <MusicNotesIcon weight="fill" /> : <PianoKeysIcon weight="fill" />}
      </Button>
      <Button variant="icon" subtle size="sm" active={showVelocity} disabled={sheet !== null} onClick={toggleVelocity} title={velocityLabel} aria-label={velocityLabel}>
        <ChartBarIcon weight="fill" />
      </Button>
    </>
  );

  const range = getKeyRange(config.use_88_key_layout);
  const layout = useMemo(() => buildKeyLayout(range), [range]);
  const timeline = useMemo(() => buildNoteTimeline(engine.playedNotes, range), [engine.playedNotes, range]);

  const keys = useMemo(() => {
    if (dragTime !== null) {
      return { pitches: activePitchesAt(timeline, dragTime), pedal: pedalActiveAt(engine.pedalIntervals, dragTime) };
    }
    return { pitches: new Set([...live.pitches].map((pitch) => foldPitch(pitch, range))), pedal: live.pedal };
  }, [dragTime, timeline, engine.pedalIntervals, live, range]);

  return (
    <div className="visualizer-tab">
      {toolbarSlot ? createPortal(toolbar, toolbarSlot) : toolbar}
      {sheetStatus && <p>{sheetStatus}</p>}
      {sheet !== null && <SheetView musicXml={sheet} clock={engine.clock} boundaries={engine.measureBoundaries} />}
      {sheet === null && showTimeline && (
        <NoteCanvas
          clock={engine.clock}
          timeline={timeline}
          layout={layout}
          measureBoundaries={engine.measureBoundaries}
          pedalIntervals={engine.pedalIntervals}
          horizontal={visualizerHorizontal}
          duration={engine.totalDuration}
          onDrag={setDragTime}
          onSeek={(time) => void engine.seek(time)}
        />
      )}
      {sheet === null && showVelocity && (
        <VelocityLane clock={engine.clock} timeline={timeline} shape={config} dragTime={dragTime} />
      )}
      {showPiano && (
        <PianoKeyboard layout={layout} pressedPitches={keys.pitches} pedalDown={keys.pedal} showPedal={showPianoPedal} />
      )}
    </div>
  );
}
