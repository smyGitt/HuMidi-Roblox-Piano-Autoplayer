import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HEARTED_SONGS_KEY, useHeartedSongs } from "./useHeartedSongs";

const tauriMocks = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  loadAppConfig: vi.fn<() => Promise<Record<string, unknown>>>(),
  saveAppConfig: vi.fn<(patch: Record<string, unknown>) => Promise<void>>(),
}));

vi.mock("../lib/tauri", () => tauriMocks);

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  tauriMocks.loadAppConfig.mockReset();
  tauriMocks.saveAppConfig.mockReset();
  tauriMocks.saveAppConfig.mockResolvedValue(undefined);
});

describe("useHeartedSongs", () => {
  it("restores the saved hearted songs", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({ [HEARTED_SONGS_KEY]: ["a"] });
    const { result } = renderHook(() => useHeartedSongs());
    await flush();
    expect(result.current.isHearted("a")).toBe(true);
    expect(result.current.isHearted("b")).toBe(false);
  });

  it("toggles a song and saves the list", async () => {
    tauriMocks.loadAppConfig.mockResolvedValue({});
    const { result } = renderHook(() => useHeartedSongs());
    await flush();
    act(() => result.current.toggle("a"));
    expect(result.current.isHearted("a")).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(tauriMocks.saveAppConfig).toHaveBeenCalledWith({ [HEARTED_SONGS_KEY]: ["a"] });
    act(() => result.current.toggle("a"));
    expect(result.current.isHearted("a")).toBe(false);
  });
});
