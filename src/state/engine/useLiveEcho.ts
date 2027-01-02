import { useEffect, useSyncExternalStore } from "react";
import { liveEcho } from "../../lib/liveEcho";
import { isTauri, setLiveEcho, toBackendConfig } from "../../lib/tauri";
import { toast } from "../../lib/toast";
import type { PlaybackConfig } from "../../pages/playback/types";

/** Keeps the backend's echo in step with the switch and the settings it uses. */
export function useLiveEcho(config: PlaybackConfig) {
  const on = useSyncExternalStore(liveEcho.subscribe, liveEcho.get);
  const settings = [
    config.live_delay_beats,
    config.live_delay_repeats,
    config.live_delay_bpm,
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
    void Promise.resolve(setLiveEcho(on ? toBackendConfig(config, "") : null)).catch((e) => {
      liveEcho.set(false);
      toast(String(e));
    });
  }, [on, on ? settings : ""]);
}
