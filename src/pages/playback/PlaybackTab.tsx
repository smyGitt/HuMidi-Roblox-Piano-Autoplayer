import { CaretLeftIcon, FloppyDiskIcon, FootprintsIcon, MusicNotesIcon, PersonSimpleIcon, PianoKeysIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePersistedState } from "../../state/usePersistedState";
import { Drawer } from "../../components/Drawer";
import { LoadFlowFooter } from "../../components/LoadFlowFooter";
import { LayerPortal } from "../../components/LayerPortal";
import { PartsList, PartsListHeader } from "../../components/PartsList";
import { drawerDepth, raiseDrawer, toggleDrawer, type DrawerId, type DrawerStack } from "../../lib/drawerStack";
import { useDrawerEscape } from "../../lib/useDrawerEscape";
import { useDrawerState } from "../../state/DrawerContext";
import { TabPage } from "../../components/TabPage";
import { SavedSongsPanel } from "./SavedSongsPanel";
import { SongPage } from "./SongPage";
import { groupSavesBySong, withSongFolders } from "./groupSaves";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { IMAGE_EXTENSIONS } from "../../lib/imageExtensions";
import { MIDI_EXTENSIONS } from "../../lib/midiExtensions";
import { fileNameFromPath } from "../../lib/fileNameFromPath";
import { previousStep } from "../../lib/loadFlow";
import { PerformanceCard } from "./PerformanceCard";
import { OptionsCard } from "./OptionsCard";
import { TempoCard } from "./TempoCard";
import { PedalThresholds } from "./PedalThresholds";
import { PedalOptions } from "./PedalOptions";
import { PedalGrid } from "./PedalGrid";
import { PEDAL_AI_STYLE } from "./pedalTiles";
import { HumanizeMasterRow } from "./HumanizeMasterRow";
import { HumRow } from "./HumRow";
import { InfoTip } from "../../components/InfoTip";
import { ApplyToast } from "./ApplyToast";
import { StalePedalNotice } from "./StalePedalNotice";
import { Card } from "../../components/Card";
import { LoadSaveDialog, type SaveEntry } from "../../dialogs/LoadSaveDialog";
import { ThumbnailCropDialog } from "../../dialogs/ThumbnailCropDialog";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { useAppSettings } from "../../state/AppSettingsContext";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { useLog } from "../../state/LogContext";
import {
  isTauri,
  getSaveDir,
  listSaves,
  getSongThumbnails,
  setSongThumbnailById,
  setSongThumbnailFromPngDataUrl,
  readImageDataUrl,
  listSongFolders,
  createSongFolder,
  getSongSheet,
  setSongMidi,
  renameSong,
  type SongFolder,
  renameSave,
  deleteSave,
  type SaveSummary,
} from "../../lib/tauri";
import { Checkbox } from "../../components/Field";
import { formatSaveTime } from "../../lib/formatSaveTime";
import { NO_PEDAL_STYLE } from "./types";
import { Button } from "../../components/Button";
import { ResetButton } from "../../components/ResetButton";
import {
  HANDS_AND_IMPERFECTION_DEFAULTS,
  TIMING_AND_FEEL_DEFAULTS,
} from "./humanizeDefaults";
import { HumanizeGrid } from "./HumanizeGrid";
import { HumanizeSavedPresets } from "./HumanizeSavedPresets";
import { HumanizePresetDialog } from "../../dialogs/HumanizePresetDialog";
import {
  HUMANIZE_PRESETS,
  MISTAKE_CHANCE_MAX,
  addUserPreset,
  detectPreset,
  parseUserPresets,
  presetSettings,
  removeUserPreset,
  type UserPreset,
} from "./humanizePresets";

const INFO_TABS = ["Info"] as const;


function ignoreTabChange() {}

function toSaveEntry(s: SaveSummary): SaveEntry {
  return {
    filepath: s.path,
    sourceMidiName: s.song_name,
    saveName: s.filename.replace(/\.json$/i, ""),
    createdAt: s.created,
    tempo: s.tempo,
    pedalStyle: s.pedal_style,
    use88Key: s.use_88_key_layout,
    humanization: s.humanization,
  };
}

export function PlaybackTab({
  selection,
  searchQuery,
  onFolderOpened,
  drawersOnly = false,
}: {
  selection?: { songId: string } | null;
  searchQuery?: string;
  onFolderOpened?: (songId: string) => void;
  drawersOnly?: boolean;
}) {
  const localDrawers = useState<DrawerStack>([]);
  const sharedDrawers = useDrawerState();
  const drawers = sharedDrawers?.stack ?? localDrawers[0];
  const setDrawers = sharedDrawers?.setStack ?? localDrawers[1];
  const searching = (searchQuery ?? "").trim() !== "";
  const loadFlow = sharedDrawers?.loadFlow;
  const flow = loadFlow?.flow ?? null;
  const [shownFlow, setShownFlow] = useState(flow);
  if (flow && flow !== shownFlow) setShownFlow(flow);
  useDrawerEscape(drawers, setDrawers, flow ? loadFlow!.cancel : null);

  function drawerControls(id: DrawerId) {
    if (!flow || !loadFlow) {
      return {
        depth: drawerDepth(drawers, id),
        onClose: () => setDrawers((stack) => toggleDrawer(stack, id)),
        onRaise: () => setDrawers((stack) => raiseDrawer(stack, id)),
        actions: undefined,
      };
    }
    return {
      depth: drawerDepth(drawers, id),
      onClose: loadFlow.cancel,
      onRaise: () => loadFlow.goTo(id),
      onBack: flow.step === id && previousStep(flow.step) !== null ? loadFlow.back : undefined,
      actions: flow.step === id ? <LoadFlowFooter step={flow.step} finishLabel={loadFlow.finishLabel} onCancel={loadFlow.cancel} onNext={loadFlow.next} /> : undefined,
    };
  }
  const { config, updateConfig } = usePlaybackConfig();
  const engine = usePlaybackEngine();
  const stalePedalWarning = flow !== null && engine.pedalStale;
  const { appendLog } = useLog();

  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [folders, setFolders] = useState<SongFolder[]>([]);
  const [cropping, setCropping] = useState<{ songId: string; source: string } | null>(null);
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [loadDialogSelected, setLoadDialogSelected] = useState<string | null>(
    null,
  );
  const { maxVisibleSaves, useGlobalSettings } = useAppSettings();
  const [userPresets, setUserPresets] = usePersistedState<UserPreset[]>(
    "humanize_user_presets",
    [],
    {
      parse: parseUserPresets,
    },
  );
  const [humanizeCustomOpen, setHumanizeCustomOpen] = useState(false);
  const [humanizeSavedOpen, setHumanizeSavedOpen] = useState(false);
  const [presetDialogOpen, setPresetDialogOpen] = useState(false);
  const activePreset = detectPreset(config, userPresets);

  function selectPreset(name: string) {
    const builtIn = HUMANIZE_PRESETS.find((preset) => preset === name);
    if (builtIn) {
      updateConfig(presetSettings(builtIn));
      return;
    }
    const own = userPresets.find((preset) => preset.name === name);
    if (own) updateConfig(own.settings);
  }

  function openLoadDialog(selectedFilepath: string | null) {
    setLoadDialogSelected(selectedFilepath);
    setLoadDialogOpen(true);
  }

  const refreshSaves = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const dir = await getSaveDir();
      const listed = dir ? await listSaves(dir) : [];
      setSaves(listed);
      const songFolders = await listSongFolders().catch(() => [] as SongFolder[]);
      setFolders(songFolders);
      const songIds = [...new Set([...listed.map((s) => s.song_id || s.song_name), ...songFolders.map((f) => f.song_id)])];
      if (songIds.length === 0) {
        setThumbnails({});
        return;
      }
      try {
        setThumbnails(await getSongThumbnails(songIds));
      } catch {
        setThumbnails({});
      }
    } catch {
      setSaves([]);
      setFolders([]);
      setThumbnails({});
    }
  }, []);

  useEffect(() => {
    void refreshSaves();
  }, [refreshSaves]);

  useEffect(() => {
    if (loadDialogOpen) void refreshSaves();
  }, [loadDialogOpen, refreshSaves]);

  useEffect(() => {
    if (engine.saveCount > 0) void refreshSaves();
  }, [engine.saveCount, refreshSaves]);

  async function handleChangeImage(songId: string) {
    const picked = await openDialog({ multiple: false, filters: [{ name: "Images", extensions: IMAGE_EXTENSIONS }] });
    if (!picked || typeof picked !== "string") return;
    try {
      setCropping({ songId, source: await readImageDataUrl(picked) });
    } catch (e) {
      appendLog(`Failed to change the song image: ${String(e)}`);
    }
  }

  async function handleCropConfirm(dataUrl: string) {
    const target = cropping;
    setCropping(null);
    if (!target) return;
    try {
      const url = await setSongThumbnailFromPngDataUrl(target.songId, dataUrl);
      setThumbnails((current) => {
        const next = { ...current };
        if (url) next[target.songId] = url;
        else delete next[target.songId];
        return next;
      });
    } catch (e) {
      appendLog(`Failed to change the song image: ${String(e)}`);
    }
  }

  async function handleRemoveImage(songId: string) {
    try {
      await setSongThumbnailById(songId, null);
      setThumbnails((current) => {
        const next = { ...current };
        delete next[songId];
        return next;
      });
    } catch (e) {
      appendLog(`Failed to remove the song image: ${String(e)}`);
    }
  }

  function loadSave(save: SaveEntry) {
    if (useGlobalSettings) {
      void engine.loadSaveWithCurrentSettings(save.filepath, save.saveName);
      return;
    }
    updateConfig({ tempo: save.tempo, use_88_key_layout: save.use88Key });
    void engine.resumeSave(save.filepath, save.saveName);
  }

  function loadSaveByPath(filepath: string) {
    const found = saves.find((s) => s.path === filepath);
    if (found) loadSave(toSaveEntry(found));
  }

  function loadSaveForEditingByPath(filepath: string) {
    const found = saves.find((s) => s.path === filepath);
    if (found) {
      const entry = toSaveEntry(found);
      void engine.loadSaveForEditing(entry.filepath, entry.saveName);
    }
  }

  async function handleAddMidi() {
    const picked = await openDialog({ multiple: true, filters: [{ name: "MIDI", extensions: MIDI_EXTENSIONS }] });
    if (!picked) return;
    const paths = typeof picked === "string" ? [picked] : picked;
    for (const path of paths) {
      try {
        const created = await createSongFolder();
        await setSongMidi(created.song_id, path);
      } catch (e) {
        appendLog(`Failed to add ${fileNameFromPath(path)}: ${String(e)}`);
      }
    }
    await refreshSaves();
  }

  async function handleRenameFolder(songId: string, name: string): Promise<string | null> {
    try {
      await renameSong(songId, name);
    } catch (e) {
      return String(e);
    }
    await refreshSaves();
    return null;
  }

  async function handleReplaceMidi(songId: string) {
    const picked = await openDialog({ multiple: false, filters: [{ name: "MIDI", extensions: MIDI_EXTENSIONS }] });
    if (!picked || typeof picked !== "string") return;
    try {
      await setSongMidi(songId, picked);
      await refreshSaves();
    } catch (e) {
      appendLog(`Failed to set the MIDI: ${String(e)}`);
    }
  }

  async function loadSheetSong(songId: string) {
    try {
      const sheet = await getSongSheet(songId);
      await engine.loadTranslatedSheet(sheet.text, sheet.bpm, songId);
    } catch (e) {
      appendLog(`Failed to load the sheet: ${String(e)}`);
    }
  }

  function handleLoadMidi(songId: string) {
    const folder = folders.find((f) => f.song_id === songId);
    if (folder?.source === "text_sheet") {
      void loadSheetSong(songId);
      return;
    }
    const path = folder?.midi_path;
    if (path) void engine.loadFile(path, fileNameFromPath(path));
  }

  function handlePlayMidi(songId: string) {
    if (folders.find((f) => f.song_id === songId)?.source !== "text_sheet") loadFlow?.expect();
    handleLoadMidi(songId);
  }

  function handleExportLoad(songId: string) {
    loadFlow?.dismiss();
    handleLoadMidi(songId);
  }

  async function handleRenameSave(filepath: string, newName: string) {
    try {
      await renameSave(filepath, newName);
      await refreshSaves();
    } catch (e) {
      appendLog(`Failed to rename save: ${String(e)}`);
    }
  }

  async function handleDeleteSave(filepath: string) {
    try {
      await deleteSave(filepath);
      await refreshSaves();
    } catch (e) {
      appendLog(`Failed to delete save: ${String(e)}`);
    }
  }

  const humanizeAll = useMemo(
    () =>
      config.vary_timing &&
      config.vary_articulation &&
      config.simulate_hands &&
      config.enable_chord_roll &&
      config.enable_tempo_sway &&
      config.enable_drift_correction &&
      config.enable_mistakes,
    [config],
  );

  function toggleAll(v: boolean) {
    updateConfig({
      simulate_hands: v,
      enable_chord_roll: v,
      vary_timing: v,
      vary_articulation: v,
      enable_tempo_sway: v,
      enable_drift_correction: v,
      enable_mistakes: v,
    });
  }

  const songsPanel = (
    <SavedSongsPanel
      searchQuery={searchQuery}
      onFolderOpened={onFolderOpened}
      thumbnails={thumbnails}
      folders={folders}
      onAddMidi={() => void handleAddMidi()}
      onRenameFolder={handleRenameFolder}
      onReplaceMidi={(songId) => void handleReplaceMidi(songId)}
      onLoadMidi={handlePlayMidi}
      onChangeImage={(songId) => void handleChangeImage(songId)}
      onRemoveImage={(songId) => void handleRemoveImage(songId)}
      saves={saves
        .slice(0, maxVisibleSaves)
        .map((s) => ({
          filepath: s.path,
          saveName: s.filename.replace(/\.json$/i, ""),
          songName: s.song_name,
          timeStr: formatSaveTime(s.last_accessed),
          songId: s.song_id || s.song_name,
        }))}
      onRefresh={() => void refreshSaves()}
      onOpenAll={() => openLoadDialog(null)}
      onLoad={loadSaveByPath}
      onLoadAndEdit={loadSaveForEditingByPath}
      onRename={(filepath, newName) => void handleRenameSave(filepath, newName)}
      onDelete={(filepath) => void handleDeleteSave(filepath)}
    />
  );

  // A song picked in the sidebar (or a library folder) gets its own flat page instead of the tabs.
  const songPage =
    selection && !searching ? (
      <SongPage
        group={
          withSongFolders(
            groupSavesBySong(
              saves.slice(0, maxVisibleSaves).map((s) => ({
                filepath: s.path,
                saveName: s.filename.replace(/\.json$/i, ""),
                songName: s.song_name,
                timeStr: formatSaveTime(s.last_accessed),
                songId: s.song_id || s.song_name,
              })),
            ),
            folders,
          ).find((g) => g.songId === selection.songId) ?? null
        }
        thumbnail={thumbnails[selection.songId] ?? null}
        onLoadMidi={handleExportLoad}
        onPlayMidi={handlePlayMidi}
        onChangeImage={(songId) => void handleChangeImage(songId)}
        onRemoveImage={(songId) => void handleRemoveImage(songId)}
        onReplaceMidi={(songId) => void handleReplaceMidi(songId)}
        onRenameFolder={handleRenameFolder}
        onRefreshSaves={refreshSaves}
        onLoad={loadSaveByPath}
        onLoadAndEdit={loadSaveForEditingByPath}
        onRename={(filepath, newName) => void handleRenameSave(filepath, newName)}
        onDelete={(filepath) => void handleDeleteSave(filepath)}
      />
    ) : null;

  // While the top search bar has text, the results replace the whole page: no tabs, nothing else.
  if (searching) {
    return (
      <div className="playback-tab">
        <div className="playback-tab__file-page">{songsPanel}</div>
      </div>
    );
  }

  return (
    <div className="playback-tab">
      {!drawersOnly &&
        (songPage ?? (
          <TabPage tabs={INFO_TABS} active={0} onChange={ignoreTabChange} hideTabs>
            <div className="playback-tab__file-page">{songsPanel}</div>
          </TabPage>
        ))}
      <LayerPortal layer={sharedDrawers?.layer}>
      {(drawers.length > 0 || loadFlow?.pending) && (
        <div
          className="drawer-backdrop"
          aria-hidden="true"
          onClick={(e) => {
            e.stopPropagation();
            if (loadFlow?.pending) return;
            if (flow && loadFlow) loadFlow.cancel();
            else setDrawers(() => []);
          }}
        />
      )}
      <Drawer id="parts" label="Parts" icon={<PianoKeysIcon weight="fill" />} heading head={<PartsListHeader />} {...drawerControls("parts")}>
        {shownFlow && (
          <PartsList
            tracks={shownFlow.tracks}
            rows={shownFlow.rows}
            onChange={(index, patch) => loadFlow?.setRow(index, patch)}
          />
        )}
      </Drawer>
      <Drawer id="playback" label="Playback" icon={<MusicNotesIcon weight="fill" />} heading {...drawerControls("playback")}>
          <div className="playback-tab__playback-page">
            <StalePedalNotice visible={stalePedalWarning} />{" "}
            <TempoCard
              tempo={config.tempo}
              originalBpm={engine.originalBpm}
              sheetBpm={engine.sheetBpm}
              onTempoChange={(v) => updateConfig({ tempo: v })}
            />{" "}
            <PerformanceCard config={config} onChange={updateConfig} />{" "}
            <OptionsCard config={config} onChange={updateConfig} />{" "}
          </div>
      </Drawer>
      <Drawer id="pedal" label="Pedal" icon={<FootprintsIcon weight="fill" />} heading {...drawerControls("pedal")}>
          <div className="playback-tab__pedal-page">
            <StalePedalNotice visible={stalePedalWarning} />
            <PedalGrid style={config.pedal_style} onSelect={(pedal_style) => updateConfig({ pedal_style })} />
            <PedalOptions
              config={config}
              onChange={updateConfig}
              midiPedalAvailable={false}
              disabled={config.pedal_style === NO_PEDAL_STYLE}
            />
            {config.pedal_style === PEDAL_AI_STYLE && (
              <PedalThresholds
                hasThresholds={
                  engine.hasCompiledPedal && engine.aiCurves !== null
                }
                confidence={engine.pedalConfidence}
                generateEnabled={engine.hasCompiledNotes}
                curves={{
                  on: config.pedal_curve_on,
                  off: config.pedal_curve_off,
                }}
                stats={engine.aiStats}
                onGenerate={engine.generatePedal}
                onCurvesChange={(curves) =>
                  updateConfig({
                    pedal_curve_on: curves.on,
                    pedal_curve_off: curves.off,
                  })
                }
              />
            )}
          </div>
      </Drawer>
      <Drawer id="humanize" label="Humanize" icon={<PersonSimpleIcon weight="fill" />} heading {...drawerControls("humanize")}>
        {stalePedalWarning && (
          <div className="playback-tab__humanize-page">
            <StalePedalNotice visible />
          </div>
        )}
        {humanizeCustomOpen ? (
          <div className="playback-tab__humanize-page">
            <div className="humanize-saved__top">
              <Button className="humanize-back" onClick={() => setHumanizeCustomOpen(false)}>
                <CaretLeftIcon weight="regular" />
                Back to presets
              </Button>
              <Button className="humanize-back" onClick={() => setPresetDialogOpen(true)}>
                <FloppyDiskIcon weight="fill" />
                Save as preset
              </Button>
            </div>
            <HumanizeMasterRow
              humanizeAll={humanizeAll}
              simulateHands={config.simulate_hands}
              chordRoll={config.enable_chord_roll}
              onHumanizeAllChange={toggleAll}
              onSimulateHandsChange={(v) => updateConfig({ simulate_hands: v })}
              onChordRollChange={(v) => updateConfig({ enable_chord_roll: v })}
              onReset={() =>
                updateConfig({
                  simulate_hands: false,
                  enable_chord_roll: false,
                })
              }
            />{" "}
            <Card
              title="TIMING & FEEL"
              accordion={{
                summary: onCountSummary([
                  config.vary_timing,
                  config.vary_articulation,
                  config.enable_tempo_sway,
                ]),
              }}
              titleButtons={
                <ResetButton
                  onReset={() => updateConfig(TIMING_AND_FEEL_DEFAULTS)}
                />
              }
            >
              {" "}
              <HumRow
                name="Vary Timing"
                desc="notes start a little early or late, like a real player"
                checked={config.vary_timing}
                onCheckedChange={(v) => updateConfig({ vary_timing: v })}
                min={0}
                max={0.1}
                value={config.timing_variance}
                suffix=" s"
                decimals={3}
                onValueChange={(v) => updateConfig({ timing_variance: v })}
              />{" "}
              <HumRow
                name="Vary Articulation"
                desc="some notes get held a bit longer or shorter"
                checked={config.vary_articulation}
                onCheckedChange={(v) => updateConfig({ vary_articulation: v })}
                min={50}
                max={100}
                value={config.articulation}
                suffix="%"
                decimals={1}
                onValueChange={(v) => updateConfig({ articulation: v })}
              />{" "}
              <HumRow
                name="Tempo Sway"
                desc="the speed drifts a little faster and slower as the song goes"
                checked={config.enable_tempo_sway}
                onCheckedChange={(v) => updateConfig({ enable_tempo_sway: v })}
                min={0}
                max={0.1}
                value={config.tempo_sway_intensity}
                suffix=" s"
                decimals={3}
                onValueChange={(v) => updateConfig({ tempo_sway_intensity: v })}
              />{" "}
              <div className="control-row hum-row__indent">
                {" "}
                <label className="check-pair__inline">
                  {" "}
                  <Checkbox
                    disabled={!config.enable_tempo_sway}
                    checked={config.invert_tempo_sway}
                    onChange={(e) =>
                      updateConfig({ invert_tempo_sway: e.target.checked })
                    }
                  />{" "}
                  Invert Sway{" "}
                </label>{" "}
                <InfoTip text="makes the speed changes go the opposite way" />{" "}
              </div>{" "}
            </Card>{" "}
            <Card
              title="HANDS & IMPERFECTION"
              accordion={{
                summary: onCountSummary([
                  config.enable_drift_correction,
                  config.enable_mistakes,
                ]),
                defaultOpen: false,
              }}
              titleButtons={
                <ResetButton
                  onReset={() => updateConfig(HANDS_AND_IMPERFECTION_DEFAULTS)}
                />
              }
            >
              {" "}
              <HumRow
                name="Hand Drift"
                desc="your hands slowly slip out of sync with each other"
                checked={config.enable_drift_correction}
                onCheckedChange={(v) =>
                  updateConfig({ enable_drift_correction: v })
                }
                min={0}
                max={100}
                value={config.drift_decay_factor}
                suffix="%"
                decimals={1}
                onValueChange={(v) => updateConfig({ drift_decay_factor: v })}
              />{" "}
              <HumRow
                name="Mistake Chance"
                desc="once in a while a note gets missed or played wrong"
                checked={config.enable_mistakes}
                onCheckedChange={(v) => updateConfig({ enable_mistakes: v })}
                min={0}
                max={MISTAKE_CHANCE_MAX}
                value={config.mistake_chance}
                suffix="%"
                decimals={1}
                onValueChange={(v) => updateConfig({ mistake_chance: v })}
              />{" "}
            </Card>{" "}
          </div>
        ) : humanizeSavedOpen ? (
          <HumanizeSavedPresets
            active={activePreset}
            userPresets={userPresets}
            onSelect={selectPreset}
            onRemove={(name) => setUserPresets((current) => removeUserPreset(current, name))}
            onCreate={() => setHumanizeCustomOpen(true)}
            onBack={() => setHumanizeSavedOpen(false)}
          />
        ) : (
          <HumanizeGrid
            active={activePreset}
            onSelect={selectPreset}
            onCustom={() => setHumanizeSavedOpen(true)}
          />
        )}
      </Drawer>

      <ApplyToast
        visible={engine.configDirty && !flow}
        onApply={() => void engine.applyConfigChanges()}
        onDiscard={engine.discardConfigChanges}
      />
      </LayerPortal>

      {cropping && (
        <ThumbnailCropDialog
          source={cropping.source}
          onConfirm={(dataUrl) => void handleCropConfirm(dataUrl)}
          onCancel={() => setCropping(null)}
        />
      )}

      {presetDialogOpen && (
        <HumanizePresetDialog
          userPresets={userPresets}
          onCancel={() => setPresetDialogOpen(false)}
          onSave={(name) => {
            setUserPresets((current) => addUserPreset(current, name, config));
            setPresetDialogOpen(false);
          }}
        />
      )}

      {cropping && (
        <ThumbnailCropDialog
          source={cropping.source}
          onConfirm={(dataUrl) => void handleCropConfirm(dataUrl)}
          onCancel={() => setCropping(null)}
        />
      )}

      {loadDialogOpen && (
        <LoadSaveDialog
          saves={saves.map(toSaveEntry)}
          initialSelected={loadDialogSelected}
          onCancel={() => setLoadDialogOpen(false)}
          onLoad={(save) => {
            loadSave(save);
            setLoadDialogOpen(false);
          }}
          onLoadAndEdit={(save) => {
            void engine.loadSaveForEditing(save.filepath, save.saveName);
            setLoadDialogOpen(false);
          }}
          onRename={(filepath, newName) =>
            void handleRenameSave(filepath, newName)
          }
          onDelete={(filepath) => void handleDeleteSave(filepath)}
        />
      )}
    </div>
  );
}
