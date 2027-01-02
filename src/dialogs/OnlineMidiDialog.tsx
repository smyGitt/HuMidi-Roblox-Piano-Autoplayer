import { useEffect, useState } from "react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import "../styles/online-midi.css";
import { onEvent, openOnlineMidi, type SongFolder } from "../lib/tauri";

const DIALOG_WIDTH = 480;
const WARNING_TEXT = "A new browser window will open on MuseScore. Search for a song there, preview a score, then use its download button.";
const SAVES_TEXT =
  "HuMidi saves the MIDI in your MIDI folder and adds it to your library. It keeps the author and the MuseScore link with the song.";
const RIGHTS_TEXT = "Scores belong to their authors. Only download what you have the right to use.";
const AFFILIATION_TEXT = "HuMidi is not an official MuseScore product and is not endorsed by MuseScore.";
const CREDIT_TEXT =
  "Downloads use dl-librescore by LibreScore (MIT license, https://github.com/LibreScore/dl-librescore). See the License page for its full text.";
const NEXT_STEP_TEXT = "MuseScore is open in its own window. On a score page, press Download MIDI to HuMidi.";
const OPEN_FAILED_TEXT = "MuseScore could not be opened.";

interface OnlineMidiDialogProps {
  onClose: () => void;
  onOpenSong: (songId: string) => void;
}

export function OnlineMidiDialog({ onClose, onOpenSong }: OnlineMidiDialogProps) {
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<SongFolder[]>([]);

  useEffect(() => {
    const listeners = [
      onEvent("online-midi-added", (folder) => {
        setError(null);
        setAdded((current) => [...current, folder]);
      }),
      onEvent("online-midi-failed", (message) => setError(message)),
    ];
    return () => listeners.forEach((listener) => void listener.then((unlisten) => unlisten()));
  }, []);

  async function open() {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      await openOnlineMidi();
      setOpened(true);
    } catch (e) {
      setOpened(false);
      setError(typeof e === "string" && e !== "" ? e : OPEN_FAILED_TEXT);
    } finally {
      setOpening(false);
    }
  }

  function openSong(songId: string) {
    onOpenSong(songId);
    onClose();
  }

  return (
    <Modal
      title="Find MIDI online"
      onClose={onClose}
      hideClose
      width={DIALOG_WIDTH}
      height="auto"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="accent" disabled={opening} onClick={() => void open()}>
            Continue
          </Button>
        </>
      }
    >
      <div className="online-midi">
        <p className="online-midi__hint">{WARNING_TEXT}</p>
        <p className="online-midi__hint">{SAVES_TEXT}</p>
        <p className="online-midi__hint">{RIGHTS_TEXT}</p>
        <p className="online-midi__hint">{AFFILIATION_TEXT}</p>
        <p className="online-midi__hint">{CREDIT_TEXT}</p>
        {opened && <p className="online-midi__hint">{NEXT_STEP_TEXT}</p>}
        {error && (
          <p className="online-midi__error" role="alert">
            {error}
          </p>
        )}
        {added.length > 0 && (
          <ul className="online-midi__added" aria-label="Added to your library">
            {added.map((folder) => (
              <li key={folder.song_id} className="online-midi__added-row">
                <Label className="online-midi__added-name">{folder.name}</Label>
                <Button aria-label={`Open ${folder.name}`} onClick={() => openSong(folder.song_id)}>
                  Open
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
