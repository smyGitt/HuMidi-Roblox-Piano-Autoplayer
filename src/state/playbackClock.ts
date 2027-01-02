const MS_PER_SECOND = 1000;

export const MAX_EXTRAPOLATION_SECONDS = 0.25;

export interface FrameScheduler {
  /** `frameMs` is the frame's timestamp, on the same timeline as `performance.now()`. */
  request: (callback: (frameMs?: number) => void) => number;
  cancel: (handle: number) => void;
}

const browserFrames: FrameScheduler = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => window.cancelAnimationFrame(handle),
};

export interface PlaybackClockOptions {
  selfTimed: boolean;
  nowMs?: () => number;
  frames?: FrameScheduler;
}

export class PlaybackClock {
  private anchorTime = 0;
  private anchorMs = 0;
  private running = false;
  private live = false;
  private jumpTarget: number | null = null;
  private durationSeconds = 0;
  private rate = 1;
  private frameHandle: number | null = null;
  private frameMs: number | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly selfTimed: boolean;
  private readonly nowMs: () => number;
  private readonly frames: FrameScheduler;

  constructor({ selfTimed, nowMs = () => performance.now(), frames = browserFrames }: PlaybackClockOptions) {
    this.selfTimed = selfTimed;
    this.nowMs = nowMs;
    this.frames = frames;
    this.anchorMs = nowMs();
  }

  time(): number {
    return this.clamp(this.isAdvancing() ? this.extrapolate(this.frameMs ?? this.nowMs()) : this.anchorTime);
  }

  duration(): number {
    return this.durationSeconds;
  }

  isAdvancing(): boolean {
    return this.running && (this.selfTimed || this.live);
  }

  report(time: number): void {
    if (this.jumpTarget !== null) {
      if (time < this.jumpTarget || time > this.jumpTarget + MAX_EXTRAPOLATION_SECONDS) return;
      this.jumpTarget = null;
    }
    const wasAdvancing = this.isAdvancing();
    this.anchorTime = wasAdvancing ? Math.max(time, Math.min(this.extrapolate(), time + MAX_EXTRAPOLATION_SECONDS)) : time;
    this.anchorMs = this.nowMs();
    this.live = true;
    if (!wasAdvancing) this.changed();
  }

  jump(time: number): void {
    this.jumpTarget = time;
    this.anchorTime = time;
    this.anchorMs = this.nowMs();
    this.live = false;
    this.changed();
  }

  /** How many song seconds pass per real second. */
  setRate(rate: number): void {
    this.anchorTime = this.time();
    this.anchorMs = this.nowMs();
    this.rate = rate;
    this.changed();
  }

  setRunning(running: boolean): void {
    if (running === this.running) return;
    this.anchorTime = this.time();
    this.anchorMs = this.nowMs();
    this.running = running;
    this.live = false;
    this.changed();
  }

  setDuration(seconds: number): void {
    if (seconds === this.durationSeconds) return;
    this.durationSeconds = seconds;
    this.changed();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.schedule();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stopFrames();
    };
  };

  private extrapolate(atMs = this.nowMs()): number {
    const elapsed = ((atMs - this.anchorMs) / MS_PER_SECOND) * this.rate;
    return this.anchorTime + (this.selfTimed ? elapsed : Math.min(elapsed, MAX_EXTRAPOLATION_SECONDS));
  }

  private clamp(time: number): number {
    return Math.min(Math.max(time, 0), this.durationSeconds);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
    this.schedule();
  }

  private schedule(): void {
    if (this.frameHandle !== null || this.listeners.size === 0 || !this.isAdvancing()) return;
    this.frameHandle = this.frames.request(this.tick);
  }

  private tick = (frameMs?: number): void => {
    this.frameHandle = null;
    // Sample every listener at the frame's own timestamp. Reading the wall clock here would add
    // however late this callback happens to run, which shows up as uneven scrolling.
    this.frameMs = frameMs ?? null;
    try {
      for (const listener of this.listeners) listener();
    } finally {
      this.frameMs = null;
    }
    this.schedule();
  };

  private stopFrames(): void {
    if (this.frameHandle === null) return;
    this.frames.cancel(this.frameHandle);
    this.frameHandle = null;
  }
}
