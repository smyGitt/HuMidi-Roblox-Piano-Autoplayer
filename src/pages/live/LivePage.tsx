import { useMemo, useSyncExternalStore } from "react";
import { getKeyRange, foldPitch } from "../../lib/keyRange";
import { liveNotes, livePedal, liveSettings } from "../../lib/liveMidi";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { LiveDelayCard } from "../playback/LiveDelayCard";
import { VelocityCard } from "../playback/VelocityCard";
import { buildKeyLayout } from "../visualizer/keyLayout";
import { LiveRoll } from "../visualizer/LiveRoll";
import { PianoKeyboard } from "../visualizer/PianoKeyboard";
import { MidiCard } from "./MidiCard";
import "./live.css";

/** Playing your own MIDI keyboard, apart from the autoplayer. */
export function LivePage() {
  const { globalConfig, updateGlobalConfig } = usePlaybackConfig();
  const notes = useSyncExternalStore(liveNotes.subscribe, liveNotes.get);
  const pedal = useSyncExternalStore(livePedal.subscribe, livePedal.get);
  const { listen } = useSyncExternalStore(liveSettings.subscribe, liveSettings.get);
  const range = getKeyRange(globalConfig.use_88_key_layout);
  const layout = useMemo(() => buildKeyLayout(range), [range]);
  const held = useMemo(
    () => new Set(notes.filter((n) => n.end === undefined).map((n) => foldPitch(n.pitch, range))),
    [notes, range],
  );

  return (
    <div className="live-page">
      <div className="live-page__stage">
        {listen ? <LiveRoll layout={layout} /> : <p className="live-page__off">Turn on "Listen to MIDI keyboard" to start.</p>}
        <PianoKeyboard layout={layout} pressedPitches={held} pedalDown={pedal} showPedal />
      </div>
      <div className="live-page__settings">
        <MidiCard config={globalConfig} onChange={updateGlobalConfig} />
        <VelocityCard config={globalConfig} onChange={updateGlobalConfig} />
        <LiveDelayCard config={globalConfig} onChange={updateGlobalConfig} playingOnly />
      </div>
    </div>
  );
}
