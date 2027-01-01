import { PlusIcon } from "@phosphor-icons/react";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import { useAddToPlaylist } from "../pages/playlist/useAddToPlaylist";
import { usePlaylists } from "../state/PlaylistsContext";

const ADD_TO_DIALOG_WIDTH = 420;
const NO_PLAYLISTS_TEXT = "No playlists yet.";
const ADDED_TEXT = "Added";

interface AddToPlaylistDialogProps {
  songId: string;
  songName: string;
  onClose: () => void;
}

export function AddToPlaylistDialog({ songId, songName, onClose }: AddToPlaylistDialogProps) {
  const { playlists, create } = usePlaylists();
  const addToPlaylist = useAddToPlaylist();

  return (
    <Modal
      title={`Add ${songName} to a playlist`}
      onClose={onClose}
      hideClose
      width={ADD_TO_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={() => void addToPlaylist(create(), [songId])}>
            <PlusIcon weight="regular" />
            New playlist
          </Button>
          <Button variant="accent" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="add-songs">
        <div className="add-songs__list" role="list">
          {playlists.map((playlist) => {
            const added = playlist.songIds.includes(songId);
            return (
              <div key={playlist.id} className="add-songs__row" role="listitem">
                <Button variant="bare" className="add-songs__name" disabled={added} onClick={() => void addToPlaylist(playlist.id, [songId])}>
                  {playlist.name}
                </Button>
                {added && <Label className="add-songs__empty">{ADDED_TEXT}</Label>}
              </div>
            );
          })}
          {playlists.length === 0 && <Label className="add-songs__empty">{NO_PLAYLISTS_TEXT}</Label>}
        </div>
      </div>
    </Modal>
  );
}
