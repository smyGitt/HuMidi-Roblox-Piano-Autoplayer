import { invoke } from "@tauri-apps/api/core";

export async function startBinding(): Promise<void> {
  return invoke("start_binding");
}

export async function startSaveBinding(): Promise<void> {
  return invoke("start_save_binding");
}

export async function forwardKey(code: string, pressed: boolean): Promise<void> {
  return invoke("forward_key", { code, pressed });
}

export async function getHotkeys(): Promise<[string, string]> {
  return invoke("get_hotkeys");
}

export type HotkeyAction = "rewind" | "skip" | "velocity_down" | "velocity_up" | "tempo_down" | "tempo_up" | "prev_song" | "next_song" | "live_echo";

/** Order matches HotkeyAction::ALL in hotkey_manager.rs. */
export const HOTKEY_ACTIONS: { id: HotkeyAction; title: string; fallback: string }[] = [
  { id: "rewind", title: "Rewind 5 seconds", fallback: "F7" },
  { id: "skip", title: "Skip 5 seconds", fallback: "F8" },
  { id: "velocity_down", title: "Velocity volume down", fallback: "F9" },
  { id: "velocity_up", title: "Velocity volume up", fallback: "F10" },
  { id: "tempo_down", title: "Tempo down 5%", fallback: "F3" },
  { id: "tempo_up", title: "Tempo up 5%", fallback: "F4" },
  { id: "prev_song", title: "Previous song in playlist", fallback: "F1" },
  { id: "next_song", title: "Next song in playlist", fallback: "F2" },
  { id: "live_echo", title: "Live delay for your typing on/off", fallback: "F5" },
];

export async function getActionHotkeys(): Promise<string[]> {
  return invoke("get_action_hotkeys");
}

export async function startActionBinding(action: HotkeyAction): Promise<void> {
  return invoke("start_action_binding", { action });
}
