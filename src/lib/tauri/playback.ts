import { invoke } from "@tauri-apps/api/core";
import type { VelocityShape } from "../velocity";
import type { PlaybackConfig } from "../../pages/playback/types";
import { toBackendConfig } from "./config";

export const BLOCKED_INPUT_PREFIX = "Blocked unsafe input: ";

export function blockedInputMessage(error: unknown): string | null {
  const text = String(error);
  const start = text.indexOf(BLOCKED_INPUT_PREFIX);
  return start === -1 ? null : text.slice(start);
}

export async function startPlayback(config: PlaybackConfig, midiFile: string, startTime: number): Promise<void> {
  return invoke("start_playback", { config: toBackendConfig(config, midiFile), startTime });
}

export async function togglePause(): Promise<void> {
  return invoke("toggle_pause");
}

export async function setVelocity(shape: VelocityShape): Promise<void> {
  return invoke("set_velocity", {
    curve: shape.velocity_curve,
    scale: shape.velocity_scale,
    min: shape.velocity_min,
    max: shape.velocity_max,
  });
}

export async function stopPlayback(): Promise<void> {
  return invoke("stop_playback");
}

export async function clearLoadedSong(): Promise<void> {
  return invoke("clear_loaded_song");
}

export async function seekPlayback(targetTime: number): Promise<void> {
  return invoke("seek_playback", { targetTime });
}

export async function setSpeed(speed: number): Promise<void> {
  return invoke("set_speed", { speed });
}
