import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function setSaveDir(path: string): Promise<void> {
  return invoke("set_save_dir", { path });
}

export async function getSaveDir(): Promise<string> {
  return invoke("get_save_dir");
}

export async function setMidiDir(path: string): Promise<void> {
  return invoke("set_midi_dir", { path });
}

export async function getMidiDir(): Promise<string> {
  return invoke("get_midi_dir");
}

export async function loadAppConfig(): Promise<Record<string, unknown>> {
  return invoke("load_app_config");
}

export async function saveAppConfig(patch: Record<string, unknown>): Promise<void> {
  return invoke("save_app_config", { patch });
}

export async function writeTextFile(path: string, contents: string): Promise<void> {
  return invoke("write_text_file", { path, contents });
}

export type UpdateCheckOutcome =
  | { status: "update_available"; tag: string; url: string }
  | { status: "no_update" }
  | { status: "indeterminate" };

export async function checkForUpdatesNow(): Promise<UpdateCheckOutcome> {
  return invoke("check_for_updates_now");
}

export async function getAppVersion(): Promise<string> {
  return getVersion();
}

export async function writeLog(level: string, message: string): Promise<void> {
  return invoke("write_log", { level, message });
}

export async function getLogDir(): Promise<string> {
  return invoke("get_log_dir");
}
