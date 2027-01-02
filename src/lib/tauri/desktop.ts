import { invoke } from "@tauri-apps/api/core";

export async function focusSober(): Promise<void> {
  return invoke("focus_sober");
}

export async function refreshSoberFocus(): Promise<void> {
  return invoke("refresh_sober_focus");
}

export async function showOsd(icon: string, text: string): Promise<void> {
  return invoke("show_osd", { icon, text });
}
