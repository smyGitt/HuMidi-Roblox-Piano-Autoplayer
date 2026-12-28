import { useCallback, useState } from "react";
import { ArrowsClockwiseIcon, CaretLeftIcon, RowsIcon, SquaresFourIcon, GearSixIcon, MusicNoteIcon, PlusIcon, SmileyMeltingIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { Pager } from "../../components/Pager";
import { TextInput } from "../../components/Field";
import { EditFolderDialog } from "../../dialogs/EditFolderDialog";
import { FolderInfoDialog } from "../../dialogs/FolderInfoDialog";
import { FolderRow } from "./FolderRow";
import { FolderTile } from "./FolderTile";
import { SaveRow } from "./SaveRow";
import type { SongFolder } from "../../lib/tauri";
import { paginate } from "../../lib/pagination";
import { useGridCapacity } from "../../lib/useGridCapacity";
import { usePageKeys } from "../../lib/usePageKeys";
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
  onRemoveImage: (songId: string) => void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

const ADD_MIDI_LABEL = "Add MIDI files";
const NO_FOLDERS_MATCH_TEXT = "No folders match your search.";
const NO_SAVES_MATCH_TEXT = "No saves match your search.";
const NO_SAVES_TEXT = "Uhh.. not seeing any saves here";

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
  onRemoveImage,
  onLoad,
  onLoadAndEdit,
  onRename,
  onDelete,
}: SavedSongsPanelProps) {
  const [openSongId, setOpenSongId] = useState<string | null>(null);
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [showingInfo, setShowingInfo] = useState(false);
  const [listView, setListView] = useState(false);
  const [query, setQuery] = useState("");
  const [firstIndex, setFirstIndex] = useState(0);
  const groups = withSongFolders(groupSavesBySong(saves), folders);
  const openGroup = groups.find((g) => g.songId === openSongId) ?? null;
  const needle = query.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(needle);
  const visibleGroups = groups.filter((g) => matches(g.songName));
  const visibleSaves = openGroup ? openGroup.saves.filter((s) => matches(s.saveName)) : [];

  const { areaRef, capacity } = useGridCapacity(`${listView} ${visibleGroups.length}`);
  const allItems = [
    listView ? (
      <Button key="all" variant="bare" className="folder-action-row" onClick={onOpenAll} title="All saves" aria-label="All saves">
        <Label>View All</Label>
      </Button>
    ) : (
      <Button key="all" variant="bare" className="all-saves-tile" onClick={onOpenAll} title="All saves" aria-label="All saves">
        <span className="all-saves-tile__line">View</span>
        <span className="all-saves-tile__line">All</span>
      </Button>
    ),
    ...visibleGroups.map((g) => {
      const Folder = listView ? FolderRow : FolderTile;
      return (
        <Folder
          key={g.songId}
          name={g.songName}
          count={g.saves.length}
          thumbnail={thumbnails[g.songId] ?? null}
          onOpen={() => openFolder(g.songId)}
        />
      );
    }),
    listView ? (
      <Button key="add" variant="bare" className="folder-action-row" onClick={onAddMidi} title={ADD_MIDI_LABEL} aria-label={ADD_MIDI_LABEL}>
        <PlusIcon />
        <Label>{ADD_MIDI_LABEL}</Label>
      </Button>
    ) : (
      <Button key="add" variant="bare" className="all-saves-tile" onClick={onAddMidi} title={ADD_MIDI_LABEL} aria-label={ADD_MIDI_LABEL}>
        <PlusIcon />
      </Button>
    ),
  ];
  const { page, pageCount, pageSize, items } = paginate(allItems, capacity, firstIndex);
  const showPage = useCallback((next: number) => setFirstIndex(next * pageSize), [pageSize]);
  usePageKeys(!openGroup, page, pageCount, showPage);

  function openFolder(songId: string) {
    setEditing(false);
    setShowingInfo(false);
    setQuery("");
    setOpenSongId(songId);
  }

  function leaveFolder() {
    setOpenSongId(null);
    setEditing(false);
    setShowingInfo(false);
    setQuery("");
  }

  const searchRow = (
        <div className="saved-songs__search">
          <TextInput aria-label="Search" placeholder="Search" value={query} onChange={(e) => {
            setQuery(e.target.value);
            setFirstIndex(0);
          }} />
          <Button subtle onClick={onRefresh} title="Refresh list">
            <ArrowsClockwiseIcon weight="fill" />
            Refresh list
          </Button>
          {!openGroup && (
            <div className="saved-songs__views">
              <Button variant="icon" subtle aria-label="Grid view" title="Grid view" aria-pressed={!listView} onClick={() => setListView(false)}>
                <SquaresFourIcon weight="fill" />
              </Button>
              <Button variant="icon" subtle aria-label="List view" title="List view" aria-pressed={listView} onClick={() => setListView(true)}>
                <RowsIcon weight="fill" />
              </Button>
            </div>
          )}
        </div>
  );

  return (
    <div className="saved-songs">
      {openGroup && (
        <div className="saved-songs__toolbar">
          <Button variant="tab" active onClick={leaveFolder} title="Back to folders">
            <CaretLeftIcon />
            Back to folders
          </Button>
        </div>
      )}
      {openGroup && searchRow}
      {openGroup ? (
        <>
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
            {visibleSaves.map((s) => (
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
            {openGroup.saves.length > 0 && visibleSaves.length === 0 && (
              <Label className="saved-songs__placeholder">{NO_SAVES_MATCH_TEXT}</Label>
            )}
            {openGroup.saves.length === 0 && (
              <div className="saved-songs__empty">
                <SmileyMeltingIcon weight="fill" />
                <Label className="saved-songs__placeholder">{NO_SAVES_TEXT}</Label>
              </div>
            )}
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
              onRemoveImage={() => onRemoveImage(openGroup.songId)}
              onChangeMidi={() => onReplaceMidi(openGroup.songId)}
              onRename={(name) => onRenameFolder(openGroup.songId, name)}
              onClose={() => setEditing(false)}
            />
          )}
        </>
      ) : (
        <div className="folders-view">
          {searchRow}
          <div className="folders-view__pages" ref={areaRef}>
            <div className={listView ? "saved-songs__folders saved-songs__folders--list" : "saved-songs__folders"}>
              {items}
            </div>
            {groups.length === 0 && <Label className="saved-songs__placeholder">No saved songs.</Label>}
            {groups.length > 0 && visibleGroups.length === 0 && (
              <Label className="saved-songs__placeholder">{NO_FOLDERS_MATCH_TEXT}</Label>
            )}
          </div>
          {pageCount > 1 && <Pager page={page} pageCount={pageCount} onPage={showPage} />}
        </div>
      )}
    </div>
  );
}
