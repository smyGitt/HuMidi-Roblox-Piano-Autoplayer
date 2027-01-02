import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import type { SaveCheckPrompt } from "../pages/playlist/usePlaylistPlayback";

const GENERATE_DIALOG_WIDTH = 440;
const PLAY_SAVED_LABEL = "Play only the songs that have saves";

interface GenerateSavesDialogProps {
  prompt: SaveCheckPrompt;
  onSetUp: () => void;
  onPlaySaved: () => void;
  onCancel: () => void;
}

function messageFor(count: number): string {
  const one = count === 1;
  return `${count} ${one ? "song" : "songs"} in this playlist ${one ? "has" : "have"} no save yet. Go through the playback setup once and it will be applied to ${one ? "it" : "all of them"}.`;
}

export function GenerateSavesDialog({ prompt, onSetUp, onPlaySaved, onCancel }: GenerateSavesDialogProps) {
  return (
    <Modal
      title="Songs need a save"
      onClose={onCancel}
      hideClose
      width={GENERATE_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          {prompt.withSaves.length > 0 && <Button onClick={onPlaySaved}>{PLAY_SAVED_LABEL}</Button>}
          <Button variant="accent" onClick={onSetUp}>
            Set up
          </Button>
        </>
      }
    >
      <div className="add-songs">
        <Label>{messageFor(prompt.missing.length)}</Label>
        <div className="add-songs__list" role="list">
          {prompt.missing.map((song) => (
            <div key={song.songId} className="add-songs__row" role="listitem">
              <Label className="add-songs__name">{song.name}</Label>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
