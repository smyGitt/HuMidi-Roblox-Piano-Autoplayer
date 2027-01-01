import { openUrl } from "@tauri-apps/plugin-opener";
import "../styles/online-midi.css";
import type { MouseEvent } from "react";
import type { SongOrigin } from "../lib/tauri";

const MUSESCORE_LINK_PREFIX = "https://musescore.com/";
const CREDIT_TEXT = "MIDI from MuseScore";
const CREDIT_BY_TEXT = "MIDI from MuseScore by";
const LINK_TEXT = "View score on MuseScore";

interface SongCreditProps {
  origin: SongOrigin | null | undefined;
}

export function SongCredit({ origin }: SongCreditProps) {
  if (!origin) return null;
  const linkable = origin.url.startsWith(MUSESCORE_LINK_PREFIX);

  function open(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    void openUrl(origin!.url);
  }

  return (
    <p className="song-credit">
      {origin.author ? (
        <>
          <span className="song-credit__text">{CREDIT_BY_TEXT}</span> <span className="song-credit__author">{origin.author}</span>
        </>
      ) : (
        <span className="song-credit__text">{CREDIT_TEXT}</span>
      )}
      {linkable && (
        <a className="song-credit__link" href={origin.url} onClick={open}>
          {LINK_TEXT}
        </a>
      )}
    </p>
  );
}
