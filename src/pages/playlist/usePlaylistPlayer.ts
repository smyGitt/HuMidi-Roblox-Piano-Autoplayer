import { useCallback, useEffect, useRef, useState } from "react";
import {
  EMPTY_QUEUE,
  clearUpNext,
  cycleRepeat,
  enqueue,
  enqueueNext,
  nextOf,
  nowPlayingOf,
  previousOf,
  startQueue,
  type Playlist,
  type PlaylistQueue,
  type RepeatMode,
} from "./playlists";

const NO_UP_NEXT: string[] = [];

interface PlaylistPlayerOptions {
  finishedCount: number;
  loadSong: (songId: string, playlistId: string) => Promise<boolean>;
  isSongLoaded: (songId: string) => boolean;
  random?: () => number;
  requestPlay?: () => void;
}

export function usePlaylistPlayer({ finishedCount, loadSong, isSongLoaded, random = Math.random, requestPlay }: PlaylistPlayerOptions) {
  const [queue, setQueue] = useState<PlaylistQueue>(EMPTY_QUEUE);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const queueRef = useRef(queue);
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat;
  const loadSongRef = useRef(loadSong);
  loadSongRef.current = loadSong;
  const isSongLoadedRef = useRef(isSongLoaded);
  isSongLoadedRef.current = isSongLoaded;
  const requestPlayRef = useRef(requestPlay);
  requestPlayRef.current = requestPlay;
  const seenFinished = useRef(finishedCount);
  const loadToken = useRef(0);

  const replace = useCallback((next: PlaylistQueue) => {
    queueRef.current = next;
    setQueue(next);
  }, []);

  const stop = useCallback(() => {
    loadToken.current += 1;
    replace(EMPTY_QUEUE);
  }, [replace]);

  const go = useCallback(
    (next: PlaylistQueue, failedInARow = 0, attemptLimit = next.order.length + (next.upNext ?? []).length) => {
      const token = ++loadToken.current;
      replace(next);
      void (async () => {
        const loaded = await loadSongRef.current(nowPlayingOf(next)!, next.playlistId).catch(() => false);
        if (token !== loadToken.current) return;
        if (loaded) {
          requestPlayRef.current?.();
          return;
        }
        const following = nextOf(queueRef.current, repeatRef.current, false);
        if (following && failedInARow + 1 < attemptLimit) go(following, failedInARow + 1, attemptLimit);
        else stop();
      })();
    },
    [replace, stop],
  );

  const advance = useCallback(
    (finished: boolean) => {
      const following = nextOf(queueRef.current, repeatRef.current, finished);
      if (following) go(following);
      else stop();
    },
    [go, stop],
  );

  const next = useCallback(() => advance(false), [advance]);

  const previous = useCallback(() => {
    const before = previousOf(queueRef.current);
    if (before) go(before);
  }, [go]);

  const start = useCallback(
    (playlist: Playlist, songIds: string[], startSongId?: string) => {
      const started = startQueue(playlist.id, songIds, playlist.shuffle, random, startSongId);
      if (started.order.length > 0) go(started);
    },
    [go, random],
  );

  const toggleRepeat = useCallback(() => setRepeat(cycleRepeat), []);
  const playNext = useCallback((songId: string) => replace(enqueueNext(queueRef.current, songId)), [replace]);
  const addToQueue = useCallback((songId: string) => replace(enqueue(queueRef.current, songId)), [replace]);
  const clearQueue = useCallback(() => replace(clearUpNext(queueRef.current)), [replace]);

  useEffect(() => {
    if (finishedCount === seenFinished.current) return;
    seenFinished.current = finishedCount;
    const current = nowPlayingOf(queueRef.current);
    if (current === null) return;
    if (!isSongLoadedRef.current(current)) return;
    advance(true);
  }, [finishedCount, advance]);

  const active = queue.order.length > 0;
  return {
    playlistId: active ? queue.playlistId : null,
    nowPlayingSongId: nowPlayingOf(queue),
    upNext: queue.upNext ?? NO_UP_NEXT,
    repeat,
    hasNext: nextOf(queue, repeat) !== null,
    hasPrevious: previousOf(queue) !== null,
    start,
    next,
    previous,
    stop,
    toggleRepeat,
    playNext,
    addToQueue,
    clearQueue,
  };
}
