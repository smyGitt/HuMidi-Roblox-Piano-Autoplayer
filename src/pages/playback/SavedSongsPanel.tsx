import { useEffect, useState } from "react";
import { ArrowsClockwiseIcon, CaretLeftIcon, GearSixIcon, MusicNoteIcon, PlusIcon, SmileyMeltingIcon, SmileyMehIcon } from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { Pager } from "../../components/Pager";
import { TextInput } from "../../components/Field";
import { EditFolderDialog } from "../../dialogs/EditFolderDialog";
import { FolderInfoDialog } from "../../dialogs/FolderInfoDialog";
import { FolderRow } from "./FolderRow";
import { SaveTrackRow } from "./SaveTrackRow";
import { sortSaves } from "./sortSaves";
import { useSaveMarks } from "../../state/useSaveMarks";
import { usePlayFrom } from "../../state/usePlayFrom";
import type { SongFolder } from "../../lib/tauri";
import { useWindowedList } from "../../lib/useWindowedList";
import { groupSavesBySong, withSongFolders } from "./groupSaves";

export interface SavedSong {
  filepath: string;
  saveName: string;
  songName: string;
  timeStr: string;
  songId: string;
}

interface SavedSongsPanelProps {
  /** Text typed in the app's top search bar: while set, the folder grid is shown, filtered by it. */
  searchQuery?: string;
  /** Called when a folder is opened from the grid, so the top search can be dismissed. */
  onFolderOpened?: (songId: string) => void;
  /** A song picked elsewhere (the sidebar): its folder is opened here. */
  selection?: { songId: string } | null;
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
const NOT_FOUND_TEXT = "Hmm.. I can't find that song here..";

function spacer(key: string, height: number) {
  return height > 0 ? [<div key={key} className="saved-songs__spacer" style={{ height }} aria-hidden="true" />] : [];
}

export function SavedSongsPanel({
  searchQuery,
  onFolderOpened,
  selection,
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
  const marks = useSaveMarks();
  const playFrom = usePlayFrom();
  const [editing, setEditing] = useState(false);
  const [showingInfo, setShowingInfo] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!selection) return;
    setEditing(false);
    setShowingInfo(false);
    setQuery("");
    setOpenSongId(selection.songId);
  }, [selection]);
  const groups = withSongFolders(groupSavesBySong(saves), folders);
  const topSearch = (searchQuery ?? "").trim() !== "";
  const openGroup = topSearch ? null : (groups.find((g) => g.songId === openSongId) ?? null);
  const needle = (topSearch ? (searchQuery ?? "") : query).trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(needle);
  const visibleGroups = groups.filter((g) => matches(g.songName));
  const visibleSaves = openGroup ? openGroup.saves.filter((s) => matches(s.saveName)) : [];

  const windowed = useWindowedList(visibleGroups.length, !openGroup, `${topSearch}`);
  const folderRows = [
    ...spacer("before", windowed.beforeSpace),
    ...visibleGroups.slice(windowed.start, windowed.end).map((g, offset) => (
      <FolderRow
        key={g.songId}
        number={windowed.start + offset + 1}
        name={g.songName}
        count={g.saves.length}
        thumbnail={thumbnails[g.songId] ?? null}
        onOpen={() => openFolder(g.songId)}
      />
    )),
    ...spacer("after", windowed.afterSpace),
  ];
  const items = topSearch
    ? folderRows
    : [
        <Button key="all" variant="bare" className="folder-action-row" onClick={onOpenAll} title="All saves" aria-label="All saves">
          <Label>View All</Label>
        </Button>,
        ...folderRows,
        <Button key="add" variant="bare" className="folder-action-row" onClick={onAddMidi} title={ADD_MIDI_LABEL} aria-label={ADD_MIDI_LABEL}>
          <PlusIcon weight="regular" />
          <Label>{ADD_MIDI_LABEL}</Label>
        </Button>,
      ];

  function openFolder(songId: string) {
    onFolderOpened?.(songId);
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
          {/* The top bar is the search while it has text, so the panel's own input steps aside. */}
          {!topSearch && (
            <TextInput aria-label="Search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          )}
          <Button subtle onClick={onRefresh} title="Refresh list">
            <ArrowsClockwiseIcon weight="fill" />
            Refresh list
          </Button>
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
                <Button
                  variant="accent"
                  disabled={openGroup.source !== "text_sheet" && !openGroup.midiPath}
                  onClick={() => onLoadMidi(openGroup.songId)}
                >
                  {openGroup.source === "text_sheet" ? "Load sheet" : "Load MIDI"}
                </Button>
                <Button onClick={() => setShowingInfo(true)}>
                  More info
                </Button>
              </div>
            </div>
          </div>
          <div className="saved-songs__list" role="table">
            {(() => {
              const { pinned, unpinned } = sortSaves(visibleSaves, marks.isPinned);
              const playFromEntry = playFrom.get(openGroup.songId);
              return [...pinned, ...unpinned].map((s, i) => (
                <SaveTrackRow
                  key={s.filepath}
                  save={s}
                  index={i + 1}
                  hearted={marks.isHearted(s.filepath)}
                  pinned={marks.isPinned(s.filepath)}
                  checked={playFromEntry.saves.includes(s.filepath)}
                  onToggleChecked={() => playFrom.toggle(openGroup.songId, s.filepath)}
                  onToggleHeart={() => marks.toggleHeart(s.filepath)}
                  onTogglePin={() => marks.togglePin(s.filepath)}
                  onLoad={onLoad}
                  onLoadAndEdit={onLoadAndEdit}
                  onRename={onRename}
                  onDelete={onDelete}
                />
              ));
            })()}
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
              showMidi={openGroup.source !== "text_sheet"}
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
          <div
            className={`folders-view__pages folders-view__pages--scroll${topSearch ? " folders-view__pages--search" : ""}`}
            ref={windowed.areaRef}
            onScroll={windowed.onScroll}
          >
            <div className="saved-songs__folders">
              {items}
            </div>
            {topSearch ? (
              <div className="saved-songs__empty">
                <SmileyMehIcon weight="regular" />
                <Label className="saved-songs__placeholder">{NOT_FOUND_TEXT}</Label>
              </div>
            ) : (
              <>
                {groups.length === 0 && <Label className="saved-songs__placeholder">No saved songs.</Label>}
                {groups.length > 0 && visibleGroups.length === 0 && (
                  <Label className="saved-songs__placeholder">{NO_FOLDERS_MATCH_TEXT}</Label>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
