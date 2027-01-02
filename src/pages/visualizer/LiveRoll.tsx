import { useEffect, useRef, useSyncExternalStore } from "react";
import { describeChord } from "../../lib/chords";
import { foldPitch } from "../../lib/keyRange";
import { liveNotes } from "../../lib/liveMidi";
import { keyGeometry, type KeyLayout } from "./keyLayout";
import { readVizStyle } from "./vizStyle";
import "./live-roll.css";

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function noteName(pitch: number): string {
  return `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
}

/** What is being played, rising from the keys. Louder notes are more solid and carry their velocity. */
export function LiveRoll({ layout }: { layout: KeyLayout }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const notes = useSyncExternalStore(liveNotes.subscribe, liveNotes.get);
  const last = notes[notes.length - 1];
  const held = notes.filter((n) => n.end === undefined).map((n) => n.pitch);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const style = readVizStyle(canvas);
    const text = getComputedStyle(canvas).getPropertyValue("--text_primary").trim();
    let frame = 0;
    const draw = () => {
      frame = 0;
      let visible = false;
      const { clientWidth: width, clientHeight: height } = canvas;
      const ratio = window.devicePixelRatio;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const now = performance.now() / 1000;
      ctx.font = "11px sans-serif";
      ctx.textAlign = "center";
      for (const note of liveNotes.get()) {
        const key = keyGeometry(layout, foldPitch(note.pitch, layout.range));
        const bottom = height - (now - (note.end ?? now)) * style.secondLength;
        if (!key || bottom < 0) continue;
        visible = true;
        const top = height - (now - note.start) * style.secondLength;
        const x = key.left * width;
        const w = Math.max(1, key.width * width - style.noteGap);
        ctx.globalAlpha = 0.3 + 0.7 * (note.velocity / 127);
        ctx.fillStyle = style.noteColors.right;
        ctx.fillRect(x, top, w, Math.max(2, bottom - top));
        ctx.globalAlpha = 1;
        ctx.fillStyle = text;
        ctx.fillText(String(note.velocity), x + w / 2, Math.max(10, top - 3));
      }
      // Nothing left on screen: sleep until the next key.
      if (visible) frame = window.requestAnimationFrame(draw);
    };
    const wake = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };
    const unsubscribe = liveNotes.subscribe(wake);
    window.addEventListener("resize", wake);
    wake();
    return () => {
      unsubscribe();
      window.removeEventListener("resize", wake);
      window.cancelAnimationFrame(frame);
    };
  }, [layout]);

  return (
    <div className="live-roll">
      <p className="live-roll__chord">{describeChord(held) || "\u00a0"}</p>
      <p className="live-roll__last">
        {last ? `${noteName(last.pitch)}  ·  velocity ${last.velocity}` : "Play something on your MIDI keyboard"}
      </p>
      <canvas ref={canvasRef} className="live-roll__canvas" />
    </div>
  );
}
