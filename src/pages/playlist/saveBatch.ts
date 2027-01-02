import type { HandRole } from "../../lib/partSelection";

export interface Selection {
  index: number;
  role: HandRole;
}

export interface PlayAfter {
  songIds: string[];
  startSongId: string | null;
}

export interface BatchJob {
  playlistId: string;
  order: string[];
  names: Record<string, string>;
  position: number;
  failed: string[];
  template: Selection[] | null;
  interactiveId: string | null;
  playAfter: PlayAfter | null;
  cancelled: boolean;
}

interface StartJobOptions {
  playlistId: string;
  songIds: string[];
  names: Record<string, string>;
  interactiveId: string | null;
  playAfter: PlayAfter | null;
}

const UNKNOWN_SONG_NAME = "this song";
const AUTO_ROLE: HandRole = "Auto-Detect";

export function startJob({ playlistId, songIds, names, interactiveId, playAfter }: StartJobOptions): BatchJob {
  const first = interactiveId !== null && songIds.includes(interactiveId) ? interactiveId : null;
  const order = first === null ? songIds : [first, ...songIds.filter((id) => id !== first)];
  return {
    playlistId,
    order,
    names,
    position: 0,
    failed: [],
    template: null,
    interactiveId: first,
    playAfter,
    cancelled: false,
  };
}

export function isDone(job: BatchJob): boolean {
  return job.position >= job.order.length;
}

export function currentSongOf(job: BatchJob): string | null {
  return isDone(job) ? null : job.order[job.position];
}

export function finishSong(job: BatchJob, ok: boolean): BatchJob {
  const song = currentSongOf(job);
  const position = job.cancelled ? job.order.length : job.position + 1;
  return { ...job, position, failed: ok || song === null ? job.failed : [...job.failed, song] };
}

export function cancelJob(job: BatchJob): BatchJob {
  return { ...job, cancelled: true };
}

export function withTemplate(job: BatchJob, template: Selection[]): BatchJob {
  return { ...job, template };
}

export function progressText(job: BatchJob): string {
  const song = currentSongOf(job);
  const name = (song !== null && job.names[song]) || UNKNOWN_SONG_NAME;
  return `Generating saves ${job.position + 1} of ${job.order.length}: ${name}`;
}

export function playAfterOf(job: BatchJob): PlayAfter | null {
  if (job.cancelled || job.playAfter === null) return null;
  const songIds = job.playAfter.songIds.filter((id) => !job.failed.includes(id));
  if (songIds.length === 0) return null;
  const start = job.playAfter.startSongId;
  return { songIds, startSongId: start !== null && songIds.includes(start) ? start : null };
}

export function firstMidiSong(songIds: string[], kindOf: (songId: string) => "midi" | "text_sheet" | undefined): string | null {
  return songIds.find((id) => kindOf(id) === "midi") ?? null;
}

export function selectionFor(tracks: { index: number; is_drum: boolean }[], template: Selection[] | null): Selection[] {
  const kept = (template ?? [])
    .filter((chosen) => tracks.some((track) => track.index === chosen.index))
    .map(({ index, role }) => ({ index, role }));
  if (kept.length > 0) return kept;
  return tracks.filter((track) => !track.is_drum).map((track) => ({ index: track.index, role: AUTO_ROLE }));
}
