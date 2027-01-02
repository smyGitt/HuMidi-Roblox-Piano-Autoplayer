import { useCallback, useEffect, useRef } from "react";
import { forEachNoteInWindow, type NoteTimeline } from "../../lib/noteTimeline";
import { shapeVelocity, type VelocityShape } from "../../lib/velocity";
import type { PlaybackClock } from "../../state/playbackClock";
import { useTheme } from "../../theme/ThemeProvider";
import { horizontalWindow, horizontalX, playheadX } from "./rollGeometry";
import { readVizStyle, type VizStyle } from "./vizStyle";

interface VelocityLaneProps {
  clock: PlaybackClock;
  timeline: NoteTimeline;
  shape: VelocityShape;
  dragTime: number | null;
}

const HEAD = 6;

/** FL Studio style lane: a stem per note (height is the velocity that will be sent) and a line as long as the note. */
export function VelocityLane({ clock, timeline, shape, dragTime }: VelocityLaneProps) {
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Reading styles and sizes can force a recalculation, so both are cached between frames.
  const styleRef = useRef<VizStyle | null>(null);
  const sizeRef = useRef<{ width: number; height: number } | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const style = (styleRef.current ??= readVizStyle(canvas));
    const ratio = window.devicePixelRatio;
    const { width, height } = (sizeRef.current ??= { width: canvas.clientWidth, height: canvas.clientHeight });
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const projection = {
      time: dragTime ?? clock.time(),
      viewport: { width, height },
      secondLength: style.secondLength,
    };
    const [from, to] = horizontalWindow(projection, style.playheadFraction);
    ctx.fillStyle = style.measureLineColor;
    ctx.fillRect(0, 0, width, style.lineWidth);
    forEachNoteInWindow(timeline, from, to, (note) => {
      const x = horizontalX(note.start, projection, style.playheadFraction);
      const y = height - (shapeVelocity(note.velocity, shape) / 127) * (height - HEAD);
      ctx.fillStyle = style.noteColors[note.hand];
      const end = horizontalX(note.end, projection, style.playheadFraction);
      ctx.globalAlpha = 0.6;
      ctx.fillRect(x, y - 1, Math.max(end - x, 0), 2);
      ctx.globalAlpha = 1;
      ctx.fillRect(x, y, 2, height - y);
      ctx.fillRect(x - HEAD / 2 + 1, y - HEAD / 2, HEAD, HEAD);
    });
    ctx.fillStyle = style.progressLineColor;
    ctx.fillRect(playheadX(projection, style.playheadFraction), 0, style.lineWidth, height);
  }, [clock, timeline, shape, dragTime]);

  useEffect(() => {
    draw();
    const unsubscribe = clock.subscribe(draw);
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return unsubscribe;
    const observer = new ResizeObserver(() => {
      sizeRef.current = null;
      draw();
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [clock, draw]);

  // The new theme's colours are only in place after this effect, so redraw on the next frame.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      styleRef.current = null;
      draw();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [theme, draw]);

  return <canvas ref={canvasRef} className="velocity-lane" />;
}
