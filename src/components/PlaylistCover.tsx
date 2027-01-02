import { HeartIcon, MusicNoteIcon } from "@phosphor-icons/react";

/** A playlist's picture, or a note (a heart for favorites) when it has none. */
export function PlaylistCover({ cover, className, favorite }: { cover?: string; className?: string; favorite?: boolean }) {
  const Glyph = favorite ? HeartIcon : MusicNoteIcon;
  return (
    <span className={`cover${favorite ? " cover--favorite" : ""}${className ? ` ${className}` : ""}`} aria-hidden>
      {cover ? <img src={cover} alt="" draggable={false} /> : <Glyph weight="fill" />}
    </span>
  );
}
