import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { PlaybackConfigProvider, usePlaybackConfig } from "./PlaybackConfigContext";
import { HUMANIZE_PRESETS, matchesPreset } from "../pages/playback/humanizePresets";
import { parseSongSettings } from "../pages/playback/songSettings";

afterEach(cleanup);

const setup = () => renderHook(() => usePlaybackConfig(), { wrapper: PlaybackConfigProvider }).result;

describe("per-song settings", () => {
  it("keeps a remembered song's changes to itself", () => {
    const ctx = setup();
    act(() => ctx.current.setSongPath("/a.mid"));
    act(() => ctx.current.saveSongSettings("/a.mid", ctx.current.config));
    act(() => ctx.current.updateConfig({ tempo: 130, countdown_seconds: 7 }));
    expect(ctx.current.config.tempo).toBe(130);

    act(() => ctx.current.setSongPath("/b.mid"));
    expect(ctx.current.config.tempo).toBe(100);
    expect(ctx.current.config.countdown_seconds).toBe(7);
    expect(ctx.current.configFor("/a.mid").tempo).toBe(130);
  });

  it("lands a change made in the same tick as the load on the new song", () => {
    const ctx = setup();
    act(() => ctx.current.setSongPath("/a.mid"));
    act(() => ctx.current.saveSongSettings("/a.mid", ctx.current.config));
    act(() => {
      ctx.current.setSongPath("/b.mid");
      ctx.current.updateConfig({ transpose: 3 });
    });
    expect(ctx.current.configFor("/a.mid").transpose).toBe(0);
    expect(ctx.current.config.transpose).toBe(3);
  });

  it("keeps the global settings apart from the loaded song's own", () => {
    const ctx = setup();
    act(() => ctx.current.setSongPath("/a.mid"));
    act(() => ctx.current.saveSongSettings("/a.mid", { ...ctx.current.config, tempo: 130 }));
    expect(ctx.current.globalConfig.tempo).toBe(100);

    act(() => ctx.current.updateGlobalConfig({ tempo: 80 }));
    expect(ctx.current.globalConfig.tempo).toBe(80);
    expect(ctx.current.config.tempo).toBe(130);

    act(() => ctx.current.setConfig((c) => ({ ...c, tempo: 90 })));
    expect(ctx.current.config.tempo).toBe(130);
    act(() => ctx.current.setSongPath("/b.mid"));
    expect(ctx.current.config.tempo).toBe(90);
  });

  it("goes back to the shared settings when forgotten", () => {
    const ctx = setup();
    act(() => ctx.current.setSongPath("/a.mid"));
    act(() => ctx.current.saveSongSettings("/a.mid", ctx.current.config));
    act(() => ctx.current.updateConfig({ transpose: 5 }));
    expect(ctx.current.config.transpose).toBe(5);
    act(() => ctx.current.saveSongSettings("/a.mid", null));
    expect(ctx.current.config.transpose).toBe(0);
  });

  it("saves settings for a file that is not loaded without touching the loaded one", () => {
    const ctx = setup();
    act(() => ctx.current.setSongPath("/a.mid"));
    act(() => ctx.current.saveSongSettings("/b.mid", { ...ctx.current.config, transpose: 7 }));
    expect(ctx.current.config.transpose).toBe(0);
    expect(ctx.current.configFor("/b.mid").transpose).toBe(7);
  });

  it("drops saved values of the wrong type", () => {
    expect(parseSongSettings({ "/a.mid": { tempo: "fast", transpose: 2 }, bad: 1 })).toEqual({ "/a.mid": { transpose: 2 } });
  });
});

describe("humanizer presets", () => {
  it("all set the same keys and only one matches at a time", () => {
    const keys = Object.values(HUMANIZE_PRESETS).map((p) => Object.keys(p).sort().join());
    expect(new Set(keys).size).toBe(1);
    const ctx = setup();
    act(() => ctx.current.updateConfig(HUMANIZE_PRESETS.Sloppy));
    const matching = Object.entries(HUMANIZE_PRESETS).filter(([, p]) => matchesPreset(ctx.current.config, p));
    expect(matching.map(([name]) => name)).toEqual(["Sloppy"]);
  });
});
