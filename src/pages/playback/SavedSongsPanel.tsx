import { useState } from "react";
import { ArrowLeftIcon, ArrowsClockwiseIcon, ImageIcon, LayoutIcon, MusicNoteIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { FolderTile } from "./FolderTile";
import { SaveRow } from "./SaveRow";
import { groupSavesBySong } from "./groupSaves";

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
  onRefresh: () => void;
  onOpenAll: () => void;
  onSaveClick: (save: SavedSong) => void;
  onChangeImage: (songId: string) => void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

export function SavedSongsPanel({
  saves,
  thumbnails,
  onRefresh,
  onOpenAll,
  onSaveClick,
  onChangeImage,
  onLoad,
  onLoadAndEdit,
  onRename,
  onDelete,
}: SavedSongsPanelProps) {
  const [openSongId, setOpenSongId] = useState<string | null>(null);
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const groups = groupSavesBySong(saves);
  const openGroup = groups.find((g) => g.songId === openSongId) ?? null;

  return (
    <div className="saved-songs">
      <Button variant="icon" subtle className="saved-songs__refresh" onClick={onRefresh} title="Refresh">
        <ArrowsClockwiseIcon weight="fill" />
      </Button>
      {openGroup ? (
        <>
          <div className="saved-songs__bar">
            <Button variant="icon" subtle onClick={() => setOpenSongId(null)} title="Back to folders">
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
              <Button
                variant="bare"
                className="folder-view__change"
                aria-label="Change picture"
                title="Change picture"
                onClick={() => onChangeImage(openGroup.songId)}
              >
                <ImageIcon weight="fill" />
              </Button>
            </div>
            <div className="folder-view__side">
              <Label className="folder-view__title">{openGroup.songName}</Label>
              <div className="folder-view__actions">
                <Button onClick={() => onChangeImage(openGroup.songId)}>Edit</Button>
                <Button onClick={() => onSaveClick(openGroup.saves[0])}>More info</Button>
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
          </div>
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
                onOpen={() => setOpenSongId(g.songId)}
              />
            ))}
          </div>
          {groups.length === 0 && <Label className="saved-songs__placeholder">No saved songs.</Label>}
        </>
      )}
    </div>
  );
}
