import { useEffect, useSyncExternalStore } from "react";
import { hearNote, liveSettings, setLiveSettings } from "../../lib/liveMidi";
import { isTauri, onEvent, setLiveMidi, toBackendConfig } from "../../lib/tauri";
import { toast } from "../../lib/toast";
import type { PlaybackConfig } from "../../pages/playback/types";

/** Keeps the backend listening the way the switches and output settings say. */
export function useLiveMidi(config: PlaybackConfig) {
  const { listen, send, device } = useSyncExternalStore(liveSettings.subscribe, liveSettings.get);
  const output = [
    config.midi_connect,
    config.velocity_keys,
    config.use_88_key_layout,
    config.velocity_curve,
    config.velocity_scale,
    config.velocity_min,
    config.velocity_max,
  ].join();

  useEffect(() => {
    if (!isTauri()) return;
    const stop = onEvent("live_midi_note", ([pitch, velocity]) => hearNote(pitch, velocity));
    return () => void Promise.resolve(stop).then((unlisten) => unlisten?.());
  }, []);

  useEffect(() => {
    if (!isTauri()) return;
    void Promise.resolve(setLiveMidi(listen ? toBackendConfig(config, "") : null, device, send)).catch((e) => {
      setLiveSettings({ listen: false });
      toast(String(e));
    });
  }, [listen, send, device, listen ? output : ""]);
}
