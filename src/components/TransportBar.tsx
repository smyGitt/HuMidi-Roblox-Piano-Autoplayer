import type { CSSProperties, ReactNode } from "react";
import {
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon,
  MusicNoteIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from "@phosphor-icons/react";
import { Button } from "./Button";
import { Label } from "./Label";
import { RangeInput } from "./Field";
import { StatusIndicator, type PlaybackStatus } from "./StatusIndicator";
import type { PlaybackClock } from "../state/playbackClock";
import { useClockValue } from "../state/useClockValue";
import { DEFAULT_IMAGE_OFFSET, DEFAULT_IMAGE_ZOOM } from "../theme/tokens";

const SCRUBBER_STEPS = 10000;

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const exactTime = (time: number) => time;

interface TransportBarProps {
  /** While a song plays everything but the media controls (and the scrubber) is inert. */
  locked?: boolean;
  inert?: boolean;
  isPlaying: boolean;
  clock: PlaybackClock;
  totalTime: number;
  isCollapsed: boolean;
  status: PlaybackStatus;
  statusLabel: string;
  showStatusText: boolean;
  playEnabled: boolean;
  image?: string;
  imageZoom?: number;
  imageX?: number;
  imageY?: number;
  songTitle?: string;
  songImage?: string | null;
  /** Rendered at the start of the left side, before the now-playing block (the song's three-dots menu). */
  songMenu?: ReactNode;
  /** The favourite heart, left of the three-dots menu. */
  songHeart?: ReactNode;
  /** Icon buttons at the end of the bar, before the collapse button (the options drawers). */
  onScrub: (time: number) => void;
  onPlayPause: () => void;
  onSeekStart: () => void;
  onSeekEnd: () => void;
  onToggleCollapsed: () => void;
}

function ScrubberRow({
  clock,
  totalTime,
  onScrub,
}: {
  clock: PlaybackClock;
  totalTime: number;
  onScrub: (time: number) => void;
}) {
  const time = useClockValue(clock, exactTime);
  return (
    <div className="transport-bar__scrubber-row">
      <span className="transport-bar__time">{formatTime(time)}</span>
      <RangeInput
        className="transport-bar__scrubber"
        min={0}
        max={SCRUBBER_STEPS}
        value={totalTime > 0 ? (time / totalTime) * SCRUBBER_STEPS : 0}
        onChange={(e) => onScrub(totalTime > 0 ? (Number(e.target.value) / SCRUBBER_STEPS) * totalTime : 0)}
      />
      <span className="transport-bar__time">{formatTime(totalTime)}</span>
    </div>
  );
}

function CollapsedTime({ clock, totalTime }: { clock: PlaybackClock; totalTime: number }) {
  const seconds = useClockValue(clock, Math.floor);
  return (
    <span className="transport-bar__time">
      {formatTime(seconds)} / {formatTime(totalTime)}
    </span>
  );
}

export function TransportBar({
  locked = false,
  inert = false,
  isPlaying,
  clock,
  totalTime,
  isCollapsed,
  status,
  statusLabel,
  showStatusText,
  playEnabled,
  image,
  imageZoom = DEFAULT_IMAGE_ZOOM,
  imageX = DEFAULT_IMAGE_OFFSET,
  imageY = DEFAULT_IMAGE_OFFSET,
  songTitle,
  songImage,
  songMenu,
  songHeart,
  onScrub,
  onPlayPause,
  onSeekStart,
  onSeekEnd,
  onToggleCollapsed,
}: TransportBarProps) {
  return (
    <div className={`transport-bar${isCollapsed ? " transport-bar--collapsed" : ""}`} inert={inert}>
      {image && (
        <img
          className="transport-bar__image"
          src={image}
          alt=""
          style={{ "--image-zoom": imageZoom, "--image-x": `${imageX}px`, "--image-y": `${imageY}px` } as CSSProperties}
        />
      )}
      <ScrubberRow clock={clock} totalTime={totalTime} onScrub={onScrub} />

      <div className="transport-bar__btn-row">
        <div className="transport-bar__side transport-bar__side--start" inert={locked}>
          {!isCollapsed && (
            <div className={`transport-bar__song${songTitle ? " transport-bar__song--loaded" : ""}`}>
              {songTitle && (
                <div className="transport-bar__now-playing" title={songTitle}>
                  <span className="transport-bar__now-playing-image">
                    {songImage ? <img src={songImage} alt="" /> : <MusicNoteIcon weight="fill" />}
                  </span>
                  <Label className="transport-bar__now-playing-title">{songTitle}</Label>
                </div>
              )}
              {songTitle && songHeart}
              {songTitle && songMenu}
            </div>
          )}
          {isCollapsed && <StatusIndicator status={status} label={statusLabel} showLabel={showStatusText} />}
          {isCollapsed && <CollapsedTime clock={clock} totalTime={totalTime} />}
          {isCollapsed && songTitle && songMenu}
        </div>

        <div className="transport-bar__controls">
        <Button variant="icon" subtle glow size="md" onClick={onSeekStart} disabled={!playEnabled} title="To start">
          <SkipBackIcon weight="fill" />
        </Button>
        <Button
          variant="icon" subtle glow size="lg"
          className="transport-bar__play"
          onClick={onPlayPause}
          disabled={!playEnabled}
          title={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? <PauseCircleIcon weight="fill" /> : <PlayCircleIcon weight="fill" />}
        </Button>
        <Button variant="icon" subtle glow size="md" onClick={onSeekEnd} disabled={!playEnabled} title="To end">
          <SkipForwardIcon weight="fill" />
        </Button>
        </div>

        <div className="transport-bar__side transport-bar__side--end" inert={locked}>
          <Button
            variant="icon" subtle glow size="md"
            className="transport-bar__toggle"
            onClick={onToggleCollapsed}
            title={isCollapsed ? "Expand" : "Collapse"}
          >
            {isCollapsed ? <ArrowsOutSimpleIcon weight="fill" /> : <ArrowsInSimpleIcon weight="fill" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
