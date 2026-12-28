import type { PlaybackConfig } from "../pages/playback/types";

export type VelocityShape = Pick<PlaybackConfig, "velocity_curve" | "velocity_scale" | "velocity_min" | "velocity_max">;

/** Same math as shaped_velocity in player.rs. */
export function shapeVelocity(velocity: number, shape: VelocityShape): number {
  const normalized = Math.min(Math.max(velocity, 1), 127) / 127;
  const scaled = (normalized ** shape.velocity_curve * 127 * shape.velocity_scale) / 100;
  return Math.min(Math.max(Math.round(scaled), shape.velocity_min), shape.velocity_max);
}
