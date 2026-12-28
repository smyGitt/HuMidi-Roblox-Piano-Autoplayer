import { useEffect, useRef, useState } from "react";
import type { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { sheetStepAt, type SheetStep } from "../../lib/sheetPosition";
import type { MeasureBoundary } from "../../lib/tauri";
import type { PlaybackClock } from "../../state/playbackClock";

interface SheetViewProps {
  musicXml: string;
  clock: PlaybackClock;
  boundaries: readonly MeasureBoundary[];
}

interface Loaded {
  osmd: OpenSheetMusicDisplay;
  steps: SheetStep[];
  current: number;
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.5;

function collectSteps(osmd: OpenSheetMusicDisplay): SheetStep[] {
  const steps: SheetStep[] = [];
  const cursor = osmd.cursor;
  cursor.reset();
  while (!cursor.iterator.EndReached) {
    const measure = cursor.iterator.CurrentMeasureIndex;
    const length = osmd.Sheet.SourceMeasures[measure].Duration.RealValue;
    const offset = cursor.iterator.CurrentRelativeInMeasureTimestamp.RealValue / length;
    steps.push({ measure, offset });
    cursor.next();
  }
  cursor.reset();
  return steps;
}

/** Engraved sheet with a highlight that follows playback. */
export function SheetView({ musicXml, clock, boundaries }: SheetViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    setLoaded(null);
    setError(null);
    (async () => {
      // Loaded on demand: the library is large.
      const { OpenSheetMusicDisplay } = await import("opensheetmusicdisplay");
      if (cancelled) return;
      const osmd = new OpenSheetMusicDisplay(container, {
        autoResize: true,
        backend: "svg",
        followCursor: true,
        drawTitle: false,
      });
      await osmd.load(musicXml);
      if (cancelled) return;
      osmd.render();
      osmd.cursor.show();
      setLoaded({ osmd, steps: collectSteps(osmd), current: 0 });
    })().catch((e) => setError(String(e)));
    return () => {
      cancelled = true;
      container.replaceChildren();
    };
  }, [musicXml]);

  // Shift + wheel zooms. Plain wheel keeps scrolling the sheet.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !loaded) return;
    let timer: number | undefined;
    const redraw = () => {
      loaded.osmd.zoom = zoomRef.current;
      loaded.osmd.render();
      const cursor = loaded.osmd.cursor;
      cursor.reset();
      cursor.show();
      for (let i = 0; i < loaded.current; i++) cursor.next();
    };
    const onWheel = (event: WheelEvent) => {
      // Some webviews report Shift + wheel as horizontal scrolling.
      const delta = event.deltaY || event.deltaX;
      if (!event.shiftKey || delta === 0) return;
      event.preventDefault();
      const next = zoomRef.current * (delta < 0 ? 1.1 : 1 / 1.1);
      zoomRef.current = Math.min(Math.max(next, MIN_ZOOM), MAX_ZOOM);
      // Engraving is slow, so draw once the wheel settles.
      window.clearTimeout(timer);
      timer = window.setTimeout(redraw, 150);
    };
    // A new song keeps the chosen zoom.
    if (loaded.osmd.zoom !== zoomRef.current) redraw();
    view.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.clearTimeout(timer);
      view.removeEventListener("wheel", onWheel);
    };
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    const follow = () => {
      const target = sheetStepAt(loaded.steps, boundaries, clock.time());
      if (target === loaded.current) return;
      const cursor = loaded.osmd.cursor;
      if (target < loaded.current) {
        cursor.reset();
        loaded.current = 0;
      }
      for (; loaded.current < target; loaded.current++) cursor.next();
    };
    follow();
    return clock.subscribe(follow);
  }, [loaded, clock, boundaries]);

  return (
    <div ref={viewRef} className="sheet-view" title="Shift + scroll to zoom">
      {error && <p>Cannot draw the sheet: {error}</p>}
      {!loaded && !error && <p>Drawing sheet...</p>}
      <div ref={containerRef} />
    </div>
  );
}
