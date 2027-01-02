import type { MouseEvent } from "react";
import { MinusCircleIcon } from "@phosphor-icons/react";
import { Button } from "./Button";
import { PlaylistCover } from "./PlaylistCover";
import { useSongMenu } from "./useSongMenu";
import { FAVORITES_ID, homeOf, songName } from "../lib/playlist";
import { usePlaylist } from "../state/PlaylistContext";

export type QueueTab = "queue" | "recent";

interface QueuePanelProps {
  width: number;
  tab: QueueTab;
  onTab: (tab: QueueTab) => void;
}

export function QueuePanel({ width, tab, onTab }: QueuePanelProps) {
  const { playlists, queueNow, upNext, queuedPlayed, jump, recent, play, removeFromQueue } = usePlaylist();
  const waiting = upNext.filter((e) => e.queued);
  const rest = upNext.filter((e) => !e.queued);
  const songMenu = useSongMenu();

  function queuedRow({ file, position }: { file: string; position: number }) {
    return row(file, `${position}`, () => jump(position), {
      onMenu: (e) =>
        songMenu.open(e, file, undefined, [
          { label: "Remove from queue", icon: <MinusCircleIcon weight="fill" />, onSelect: () => removeFromQueue(position) },
        ]),
    });
  }

  function row(
    file: string,
    key: string,
    onClick: () => void,
    options: { current?: boolean; onMenu?: (e: MouseEvent) => void } = {},
  ) {
    const home = homeOf(playlists, file);
    return (
      <button
        key={key}
        type="button"
        className={`media-row${options.current ? " media-row--active" : ""}`}
        title={songName(file)}
        onClick={onClick}
        onContextMenu={options.onMenu ?? ((e) => songMenu.open(e, file))}
      >
        <PlaylistCover cover={home?.cover} favorite={home?.id === FAVORITES_ID} />
        <span className="media-row__text">
          <span className="media-row__title">{songName(file)}</span>
          <span className="media-row__meta">{home?.name ?? "Single file"}</span>
        </span>
      </button>
    );
  }

  return (
    <aside className="side-column side-column--right" style={{ width }} aria-label="Queue">
      <div className="side-column__header">
        <Button variant="tab" active={tab === "queue"} onClick={() => onTab("queue")}>
          Queue
        </Button>
        <Button variant="tab" active={tab === "recent"} onClick={() => onTab("recent")}>
          Recently played
        </Button>
      </div>
      <div className="side-column__list">
        {songMenu.element}
        {tab === "queue" ? (
          <>
            {queueNow && row(queueNow, "now", () => {}, { current: true })}
            {waiting.length > 0 && <h3 className="side-column__section">Next in queue</h3>}
            {waiting.map(queuedRow)}
            {rest.length > 0 && <h3 className="side-column__section">Next up</h3>}
            {rest.map(({ file, position }) => row(file, `${position}`, () => jump(position)))}
            {queuedPlayed.length > 0 && <h3 className="side-column__section">Queued, already played</h3>}
            {queuedPlayed.map(queuedRow)}
            {!queueNow && upNext.length === 0 && (
              <p className="side-column__empty">Nothing queued. Play a playlist, or right-click a song to queue it.</p>
            )}
          </>
        ) : (
          <>
            {recent.map((file) => row(file, file, () => play([file], 0)))}
            {recent.length === 0 && <p className="side-column__empty">Songs you play show up here.</p>}
          </>
        )}
      </div>
    </aside>
  );
}
