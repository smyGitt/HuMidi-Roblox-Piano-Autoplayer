import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { type HotkeyAction } from "./hotkeys";

export type PlayerEventMap = {
  status_updated: string;
  progress_updated: number;
  playback_finished: null;
  visualizer_updated: number[];
  live_midi_note: [number, number];
  pedal_updated: boolean;
  auto_paused: null;
  error_occurred: string;
  section_changed: number;
  playback_started: null;
  hotkey_bound_updated: string;
  hotkey_bound_save_updated: string;
  hotkey_toggle_requested: null;
  hotkey_save_requested: null;
  hotkey_action_bound: [HotkeyAction, string];
  hotkey_action_requested: HotkeyAction;
  "update-available": { tag: string; url: string; currentVersion: string };
};

export function onEvent<K extends keyof PlayerEventMap>(
  name: K,
  handler: (payload: PlayerEventMap[K]) => void,
): Promise<UnlistenFn> {
  return listen<PlayerEventMap[K]>(name, (e) => handler(e.payload));
}
