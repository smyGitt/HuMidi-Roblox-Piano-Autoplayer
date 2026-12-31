import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { DrawerStack } from "./drawerStack";
import type { TrackRow } from "./partSelection";
import { useLoadFlow } from "./useLoadFlow";

const TRACKS: TrackRow[] = [
  { index: 0, name: "Piano", instrument: "Grand", noteCount: 10, channel: 0 },
  { index: 1, name: "Bass", instrument: "Bass", noteCount: 7, channel: 1 },
];

function setup() {
  const onFinish = vi.fn();
  const onCancel = vi.fn();
  const hook = renderHook(() => {
    const [stack, setStack] = useState<DrawerStack>([]);
    const flow = useLoadFlow({ setStack, onFinish, onCancel });
    return { stack, flow };
  });
  return { hook, onFinish, onCancel };
}

describe("useLoadFlow", () => {
  it("does not start without a play request", () => {
    const { hook } = setup();
    let started = true;
    act(() => {
      started = hook.result.current.flow.startIfExpected(TRACKS);
    });
    expect(started).toBe(false);
    expect(hook.result.current.flow.flow).toBeNull();
    expect(hook.result.current.stack).toEqual([]);
  });

  it("starts on Parts once a play was requested and uses the request up", () => {
    const { hook } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => {
      expect(hook.result.current.flow.startIfExpected(TRACKS)).toBe(true);
    });
    expect(hook.result.current.flow.flow?.step).toBe("parts");
    expect(hook.result.current.stack).toEqual(["parts"]);
    act(() => hook.result.current.flow.cancel());
    act(() => {
      expect(hook.result.current.flow.startIfExpected(TRACKS)).toBe(false);
    });
  });

  it("reports a play request as pending until the flow starts or it is dismissed", () => {
    const { hook } = setup();
    expect(hook.result.current.flow.pending).toBe(false);
    act(() => hook.result.current.flow.expect());
    expect(hook.result.current.flow.pending).toBe(true);
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    expect(hook.result.current.flow.pending).toBe(false);
    act(() => hook.result.current.flow.expect());
    act(() => hook.result.current.flow.dismiss());
    expect(hook.result.current.flow.pending).toBe(false);
  });

  it("forgets a play request that was dismissed", () => {
    const { hook } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => hook.result.current.flow.dismiss());
    act(() => {
      expect(hook.result.current.flow.startIfExpected(TRACKS)).toBe(false);
    });
  });

  it("walks Parts, Playback, Humanize with Next and back again with Back", () => {
    const { hook } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    act(() => hook.result.current.flow.next());
    expect(hook.result.current.flow.flow?.step).toBe("playback");
    expect(hook.result.current.stack).toEqual(["parts", "playback"]);
    act(() => hook.result.current.flow.next());
    expect(hook.result.current.flow.flow?.step).toBe("humanize");
    expect(hook.result.current.stack).toEqual(["parts", "playback", "humanize"]);
    act(() => hook.result.current.flow.back());
    expect(hook.result.current.flow.flow?.step).toBe("playback");
    act(() => hook.result.current.flow.back());
    expect(hook.result.current.flow.flow?.step).toBe("parts");
    act(() => hook.result.current.flow.back());
    expect(hook.result.current.flow.flow?.step).toBe("parts");
  });

  it("jumps back to an earlier step but never forward", () => {
    const { hook } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    act(() => hook.result.current.flow.next());
    act(() => hook.result.current.flow.next());
    act(() => hook.result.current.flow.goTo("parts"));
    expect(hook.result.current.flow.flow?.step).toBe("parts");
    expect(hook.result.current.stack).toEqual(["parts"]);
    act(() => hook.result.current.flow.goTo("humanize"));
    expect(hook.result.current.flow.flow?.step).toBe("parts");
  });

  it("keeps the part choices while moving between steps", () => {
    const { hook } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    act(() => hook.result.current.flow.setRow(1, { included: false, role: "Left Hand" }));
    act(() => hook.result.current.flow.next());
    act(() => hook.result.current.flow.back());
    expect(hook.result.current.flow.flow?.rows[1]).toEqual({ included: false, role: "Left Hand" });
  });

  it("finishes from the last step with the chosen parts and closes everything", () => {
    const { hook, onFinish, onCancel } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    act(() => hook.result.current.flow.setRow(0, { role: "Right Hand" }));
    act(() => hook.result.current.flow.setRow(1, { included: false }));
    act(() => hook.result.current.flow.next());
    act(() => hook.result.current.flow.next());
    expect(onFinish).not.toHaveBeenCalled();
    act(() => hook.result.current.flow.next());
    expect(onFinish).toHaveBeenCalledWith([{ index: 0, role: "Right Hand" }]);
    expect(onCancel).not.toHaveBeenCalled();
    expect(hook.result.current.flow.flow).toBeNull();
    expect(hook.result.current.stack).toEqual([]);
  });

  it("cancels the whole load from any step", () => {
    const { hook, onFinish, onCancel } = setup();
    act(() => hook.result.current.flow.expect());
    act(() => void hook.result.current.flow.startIfExpected(TRACKS));
    act(() => hook.result.current.flow.next());
    act(() => hook.result.current.flow.cancel());
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onFinish).not.toHaveBeenCalled();
    expect(hook.result.current.flow.flow).toBeNull();
    expect(hook.result.current.stack).toEqual([]);
  });

  it("ignores Next, Back and cancel when no flow is running", () => {
    const { hook, onCancel } = setup();
    act(() => {
      hook.result.current.flow.next();
      hook.result.current.flow.back();
      hook.result.current.flow.cancel();
    });
    expect(onCancel).not.toHaveBeenCalled();
    expect(hook.result.current.stack).toEqual([]);
  });
});
