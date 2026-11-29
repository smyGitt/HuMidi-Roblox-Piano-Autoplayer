import { useState } from "react";
import { ArrowLeftIcon, ArrowsClockwiseIcon, GearSixIcon, LayoutIcon, MusicNoteIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { EditFolderDialog } from "../../dialogs/EditFolderDialog";
import { FolderInfoDialog } from "../../dialogs/FolderInfoDialog";
import { FolderTile } from "./FolderTile";
import { SaveRow } from "./SaveRow";
import type { SongFolder } from "../../lib/tauri";
import { groupSavesBySong, withSongFolders } from "./groupSaves";

export interface SavedSong {
  filepath: string;
  saveName: string;
  songName: string;
  timeStr: string;
  songId: string;
}

interface SavedSongsPanelProps {
  saves: SavedSong[];
  thumbnails: Record<string, string>;
  folders: SongFolder[];
  onAddMidi: () => void;
  onRenameFolder: (songId: string, name: string) => Promise<string | null>;
  onReplaceMidi: (songId: string) => void;
  onLoadMidi: (songId: string) => void;
  onRefresh: () => void;
  onOpenAll: () => void;
  onChangeImage: (songId: string) => void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

const ADD_MIDI_LABEL = "Add MIDI files";
const NO_SAVES_TEXT = "No saves in this folder.";

export function SavedSongsPanel({
  saves,
  thumbnails,
  folders,
  onAddMidi,
  onRenameFolder,
  onReplaceMidi,
  onLoadMidi,
  onRefresh,
  onOpenAll,
  onChangeImage,
  onLoad,
  onLoadAndEdit,
  onRename,
  onDelete,
}: SavedSongsPanelProps) {
  const [openSongId, setOpenSongId] = useState<string | null>(null);
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [showingInfo, setShowingInfo] = useState(false);
  const groups = withSongFolders(groupSavesBySong(saves), folders);
  const openGroup = groups.find((g) => g.songId === openSongId) ?? null;

  function leaveFolder() {
    setOpenSongId(null);
    setEditing(false);
    setShowingInfo(false);
  }

  return (
    <div className="saved-songs">
      <Button variant="icon" subtle className="saved-songs__refresh" onClick={onRefresh} title="Refresh">
        <ArrowsClockwiseIcon weight="fill" />
      </Button>
      {openGroup ? (
        <>
          <div className="saved-songs__bar">
            <Button variant="icon" subtle onClick={leaveFolder} title="Back to folders">
              <ArrowLeftIcon weight="fill" />
            </Button>
          </div>
          <div className="folder-view__head">
            <div className="folder-view__image">
              {thumbnails[openGroup.songId] ? (
                <img src={thumbnails[openGroup.songId]} alt="" />
              ) : (
                <span className="folder-view__placeholder">
                  <MusicNoteIcon weight="fill" />
                </span>
              )}
            </div>
            <div className="folder-view__side">
              <Label className="folder-view__title">{openGroup.songName}</Label>
              <div className="folder-view__actions">
                <Button variant="icon" aria-label="Edit" title="Edit" onClick={() => setEditing(true)}>
                  <GearSixIcon weight="fill" />
                </Button>
                <Button onClick={() => onReplaceMidi(openGroup.songId)}>
                  {openGroup.midiPath ? "Replace MIDI" : "Choose MIDI"}
                </Button>
                <Button variant="accent" disabled={!openGroup.midiPath} onClick={() => onLoadMidi(openGroup.songId)}>
                  Load MIDI
                </Button>
                <Button onClick={() => setShowingInfo(true)}>
                  More info
                </Button>
              </div>
            </div>
          </div>
          <div className="saved-songs__list" role="table">
            {openGroup.saves.map((s) => (
              <SaveRow
                key={s.filepath}
                save={s}
                expanded={s.filepath === expandedPath}
                onToggle={() => setExpandedPath(s.filepath === expandedPath ? null : s.filepath)}
                onLoad={onLoad}
                onLoadAndEdit={onLoadAndEdit}
                onRename={onRename}
                onDelete={onDelete}
              />
            ))}
            {openGroup.saves.length === 0 && <Label className="saved-songs__placeholder">{NO_SAVES_TEXT}</Label>}
          </div>
          {showingInfo && (
            <FolderInfoDialog
              songId={openGroup.songId}
              name={openGroup.songName}
              midiPath={openGroup.midiPath}
              thumbnail={thumbnails[openGroup.songId] ?? null}
              saveCount={openGroup.saves.length}
              lastUsed={openGroup.saves[0]?.timeStr ?? null}
              onClose={() => setShowingInfo(false)}
            />
          )}
          {editing && (
            <EditFolderDialog
              name={openGroup.songName}
              midiPath={openGroup.midiPath}
              thumbnail={thumbnails[openGroup.songId] ?? null}
              onChangeImage={() => onChangeImage(openGroup.songId)}
              onChangeMidi={() => onReplaceMidi(openGroup.songId)}
              onRename={(name) => onRenameFolder(openGroup.songId, name)}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      ) : (
        <>
          <div className="saved-songs__folders">
            <Button variant="bare" className="all-saves-tile" onClick={onOpenAll} title="All saves" aria-label="All saves">
              <LayoutIcon weight="fill" />
            </Button>
            {groups.map((g) => (
              <FolderTile
                key={g.songId}
                name={g.songName}
                count={g.saves.length}
                thumbnail={thumbnails[g.songId] ?? null}
                onOpen={() => {
                  setEditing(false);
                  setShowingInfo(false);
                  setOpenSongId(g.songId);
                }}
              />
            ))}
            <Button
              variant="bare"
              className="all-saves-tile"
              onClick={onAddMidi}
              title={ADD_MIDI_LABEL}
              aria-label={ADD_MIDI_LABEL}
            >
              <PlusIcon weight="fill" />
            </Button>
          </div>
          {groups.length === 0 && <Label className="saved-songs__placeholder">No saved songs.</Label>}
        </>
      )}
    </div>
  );
}
