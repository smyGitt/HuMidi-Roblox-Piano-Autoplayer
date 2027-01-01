import { useEffect, useRef, useState } from "react";
import {
  ArrowsClockwiseIcon,
  ExportIcon,
  InfoIcon,
  MusicNoteIcon,
  PlayCircleIcon,
  WaveformIcon,
  WaveformSlashIcon,
} from "@phosphor-icons/react";
import { Button } from "../../components/Button";
import { Label } from "../../components/Label";
import { SongCredit } from "../../components/SongCredit";
import { RenameSongDialog } from "../../dialogs/RenameSongDialog";
import { AddToPlaylistDialog } from "../../dialogs/AddToPlaylistDialog";
import { FolderInfoDialog } from "../../dialogs/FolderInfoDialog";
import { SongOptionsMenu } from "./SongOptionsMenu";
import { SaveTrackRow } from "./SaveTrackRow";
import { SaveListHeader } from "./SaveListHeader";
import { sortSaves } from "./sortSaves";
import { PlayFromMenu } from "./PlayFromMenu";
import { existingChecked } from "./playFrom";
import { usePlayFrom } from "../../state/usePlayFrom";
import { useSaveMarks } from "../../state/useSaveMarks";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { useExportSheet } from "../../lib/useExportSheet";
import { useAppSettings } from "../../state/AppSettingsContext";
import { useVisualizerPanel } from "../../state/VisualizerPanelContext";
import { displayMidiName } from "../../lib/midiName";
import { TRACK_SELECTION_CANCELLED } from "../../lib/trackSelectionEvents";
import type { SavedSong } from "./SavedSongsPanel";
import type { FolderGroup } from "./groupSaves";

interface SongPageProps {
  /** The song picked in the sidebar; null while its data is still loading. */
  group: FolderGroup<SavedSong> | null;
  thumbnail: string | null;
  onLoadMidi: (songId: string) => void;
  onPlayMidi?: (songId: string) => void;
  onChangeImage: (songId: string) => void;
  onRemoveImage: (songId: string) => void;
  onReplaceMidi: (songId: string) => void;
  onRenameFolder: (songId: string, name: string) => Promise<string | null>;
  /** Re-reads the saves from disk. */
  onRefreshSaves: () => Promise<void> | void;
  onLoad: (filepath: string) => void;
  onLoadAndEdit: (filepath: string) => void;
  onRename: (filepath: string, newName: string) => void;
  onDelete: (filepath: string) => void;
}

/** A song picked in the sidebar, laid out flat on the main card: the song block, its actions, its saves. */
export function SongPage({
  group,
  thumbnail,
  onLoadMidi,
  onPlayMidi,
  onChangeImage,
  onRemoveImage,
  onReplaceMidi,
  onRenameFolder,
  onRefreshSaves,
  onLoad,
  onLoadAndEdit,
  onRename,
  onDelete,
}: SongPageProps) {
  const [renaming, setRenaming] = useState(false);
  const [showingInfo, setShowingInfo] = useState(false);
  const [addingToPlaylist, setAddingToPlaylist] = useState(false);
  const engine = usePlaybackEngine();
  const { hideMidiExtension } = useAppSettings();
  const visualizerPanel = useVisualizerPanel();
  const marks = useSaveMarks();
  const playFrom = usePlayFrom();
  const { canExport, exportSheet } = useExportSheet();

  // The export works on the loaded song's notes. When this song is not the loaded one, Export first loads it
  // (the plain MIDI or sheet, no save and no Play Instead) and exports with the current settings once it is ready.
  const [exportPending, setExportPending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const isLoadedSong =
    group !== null && (engine.sheetSongId === group.songId || (!!group.midiPath && engine.midiFilePath === group.midiPath));

  const songId = group?.songId ?? null;
  useEffect(() => {
    setExportPending(false);
  }, [songId]);

  // Dismissing the parts dialog without confirming cancels a pending export.
  useEffect(() => {
    if (!exportPending) return;
    const cancel = () => setExportPending(false);
    window.addEventListener(TRACK_SELECTION_CANCELLED, cancel);
    return () => window.removeEventListener(TRACK_SELECTION_CANCELLED, cancel);
  }, [exportPending]);

  useEffect(() => {
    if (!exportPending) return;
    if (engine.loadError !== null) {
      setExportPending(false);
    } else if (isLoadedSong && canExport) {
      setExportPending(false);
      void exportSheet();
    }
  }, [exportPending, isLoadedSong, canExport, engine.loadError, exportSheet]);

  // The spin always finishes whole turns: it keeps going until the load is done AND the current turn ends, so a
  // refresh that takes a few milliseconds still shows one full rotation.
  const loadDone = useRef(true);

  async function refreshSaves() {
    if (refreshing) return;
    loadDone.current = false;
    setRefreshing(true);
    try {
      await onRefreshSaves();
    } finally {
      loadDone.current = true;
      // With reduced motion there is no animation, so there is no turn to wait for.
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) setRefreshing(false);
    }
  }

  function exportSong() {
    if (!group) return;
    if (isLoadedSong && canExport) {
      void exportSheet();
      return;
    }
    setExportPending(true);
    onLoadMidi(group.songId);
  }

  const entry = group ? playFrom.get(group.songId) : null;
  const checkedPaths = group && entry ? existingChecked(entry, group.saves.map((s) => s.filepath)) : [];
  const chosenPath = checkedPaths[0] ?? null;

  function play() {
    if (!group) return;
    if (chosenPath === null) {
      (onPlayMidi ?? onLoadMidi)(group.songId);
      return;
    }
    onLoad(chosenPath);
  }

  if (!group) {
    return (
      <div className="song-page">
        <Label className="song-page__empty">Loading song...</Label>
      </div>
    );
  }

  return (
    <div className="song-page">
      <div className="file-header file-header--expandable file-header--song">
        {thumbnail && (
          <div className="file-header__backdrop" aria-hidden="true">
            <img className="file-header__backdrop-image" src={thumbnail} alt="" />
          </div>
        )}
        <Button
          variant="bare"
          className="file-header__tile"
          onClick={() => onChangeImage(group.songId)}
          aria-label="Choose song image"
          title="Choose song image"
        >
          {thumbnail ? <img className="file-header__image" src={thumbnail} alt="" /> : <MusicNoteIcon weight="fill" />}
        </Button>
        <div className="file-header__main">
          <div className="file-header__info">
            <Label className="file-header__name" slide>
              {displayMidiName(group.songName, hideMidiExtension)}
            </Label>
            <SongCredit origin={group.origin} />
          </div>
          <div className="file-header__buttons">
            <Button
              variant="icon"
              subtle
              size="lg"
              className="song-page__play"
              aria-label={group.source === "text_sheet" ? "Load sheet" : "Load MIDI"}
              title={group.source === "text_sheet" ? "Load sheet" : "Load MIDI"}
              disabled={group.source !== "text_sheet" && !group.midiPath}
              onClick={play}
            >
              <PlayCircleIcon weight="fill" />
            </Button>
            <Button
              variant="icon"
              subtle
              size="md"
              className={`song-page__visualizer${visualizerPanel.open ? " song-page__visualizer--open" : ""}`}
              aria-pressed={visualizerPanel.open}
              title={visualizerPanel.open ? "Hide visualizer" : "Show visualizer"}
              onClick={visualizerPanel.toggle}
            >
              {visualizerPanel.open ? <WaveformSlashIcon /> : <WaveformIcon />}
            </Button>
            <Button variant="icon" subtle size="md" aria-label="More info" title="More info" onClick={() => setShowingInfo(true)}>
              <InfoIcon weight="fill" />
            </Button>
            <Button
              variant="icon"
              subtle
              size="md"
              aria-label="Export"
              title="Export"
              disabled={exportPending}
              onClick={exportSong}
            >
              <ExportIcon />
            </Button>
            <SongOptionsMenu
              onEditThumbnail={() => onChangeImage(group.songId)}
              onEditTitle={() => setRenaming(true)}
              onRemoveThumbnail={thumbnail ? () => onRemoveImage(group.songId) : undefined}
              onChangeMidi={group.source === "text_sheet" ? undefined : () => onReplaceMidi(group.songId)}
              onAddToPlaylist={() => setAddingToPlaylist(true)}
            />
          </div>
          <PlayFromMenu
            choices={group.saves.map((save) => ({ path: save.filepath, name: save.saveName }))}
            value={chosenPath}
            onChange={(path) => playFrom.choose(group.songId, path)}
          />
        </div>
      </div>

      <div className="song-page__content">
      <div className="song-page__saves" role="table">
        <div className="song-page__section-head">
          <Label className="song-page__section-title">Saves</Label>
          <Button
            variant="icon"
            subtle
            size="md"
            className="song-page__refresh"
            aria-label="Refresh saves"
            title="Refresh saves"
            aria-disabled={refreshing}
            onClick={() => void refreshSaves()}
          >
            <span
              className={`song-page__refresh-icon${refreshing ? " song-page__refresh-icon--spinning" : ""}`}
              onAnimationIteration={() => {
                if (loadDone.current) setRefreshing(false);
              }}
            >
              <ArrowsClockwiseIcon weight="fill" />
            </span>
          </Button>
        </div>
        {group.saves.length > 0 && <SaveListHeader />}
        {(() => {
          const { pinned, unpinned } = sortSaves(group.saves, marks.isPinned);
          return [...pinned, ...unpinned].map((s, i) => (
            <SaveTrackRow
              key={s.filepath}
              save={s}
              index={i + 1}
              hearted={marks.isHearted(s.filepath)}
              pinned={marks.isPinned(s.filepath)}
              checked={checkedPaths.includes(s.filepath)}
              onToggleChecked={() => playFrom.toggle(group.songId, s.filepath)}
              onToggleHeart={() => marks.toggleHeart(s.filepath)}
              onTogglePin={() => marks.togglePin(s.filepath)}
              onLoad={onLoad}
              onLoadAndEdit={onLoadAndEdit}
              onRename={onRename}
              onDelete={onDelete}
            />
          ));
        })()}
        {group.saves.length === 0 && <Label className="song-page__empty">No saves yet.</Label>}
      </div>
      </div>

      {showingInfo && (
        <FolderInfoDialog
          songId={group.songId}
          name={group.songName}
          midiPath={group.midiPath}
          thumbnail={thumbnail}
          saveCount={group.saves.length}
          lastUsed={group.saves[0]?.timeStr ?? null}
          onClose={() => setShowingInfo(false)}
        />
      )}
      {addingToPlaylist && (
        <AddToPlaylistDialog songId={group.songId} songName={group.songName} onClose={() => setAddingToPlaylist(false)} />
      )}
      {renaming && (
        <RenameSongDialog
          name={group.songName}
          onRename={(name) => onRenameFolder(group.songId, name)}
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  );
}
