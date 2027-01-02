import { useCallback, useEffect, useState } from "react";
import { usePersistedState } from "../../state/usePersistedState";
import { parseOneOf } from "../../state/persistedParsers";
import { TabPage } from "../../components/TabPage";
import { LoadedParts } from "./LoadedParts";
import { SavedSongsPanel } from "./SavedSongsPanel";
import { PerformanceCard } from "./PerformanceCard";
import { VelocityCard } from "./VelocityCard";
import { LiveDelayCard } from "./LiveDelayCard";
import { OptionsCard } from "./OptionsCard";
import { TempoCard } from "./TempoCard";
import { PedalAiCard } from "./PedalAiCard";
import { SongSettingsNote } from "./SongSettingsNote";
import { HumanizeControls } from "./HumanizeControls";
import { ApplyToast } from "./ApplyToast";
import { LoadSaveDialog, type SaveEntry } from "../../dialogs/LoadSaveDialog";
import { usePlaybackConfig } from "../../state/PlaybackConfigContext";
import { useAppSettings } from "../../state/AppSettingsContext";
import { usePlaybackEngine } from "../../state/PlaybackEngineContext";
import { useLog } from "../../state/LogContext";
import { isTauri, getSaveDir, listSaves, renameSave, deleteSave, type SaveSummary } from "../../lib/tauri";
import { formatSaveTime } from "../../lib/formatSaveTime";
import { NO_PEDAL_STYLE } from "./types";

const TABS = ["Info", "Playback", "Humanize"] as const;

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

interface PlaybackTabProps {
  onEditTrackSelection: () => void;
}

export function PlaybackTab({ onEditTrackSelection }: PlaybackTabProps) {
  const [subTab, setSubTab] = usePersistedState("ui_playback_subtab", 0, {
    parse: parseOneOf(TABS.map((_, index) => index)),
  });
  const { config, globalConfig, updateConfig, updateGlobalConfig, setSongPath } = usePlaybackConfig();
  const engine = usePlaybackEngine();
  const { appendLog } = useLog();

  const [saves, setSaves] = useState<SaveSummary[]>([]);
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const [loadDialogSelected, setLoadDialogSelected] = useState<string | null>(null);
  const { maxVisibleSaves } = useAppSettings();

  function openLoadDialog(selectedFilepath: string | null) {
    setLoadDialogSelected(selectedFilepath);
    setLoadDialogOpen(true);
  }

  const refreshSaves = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const dir = await getSaveDir();
      setSaves(dir ? await listSaves(dir) : []);
    } catch {
      setSaves([]);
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

  return (
    <div className="playback-tab">
      <TabPage
        tabs={TABS}
        active={subTab}
        onChange={setSubTab}
        overlay={
          subTab === 0 && (
            <LoadedParts
              parts={engine.parts}
              pedalCount={engine.pedalIntervals.length}
              onEditSelection={onEditTrackSelection}
              editEnabled={engine.tracks.length > 0}
            />
          )
        }
      >          {subTab === 0 && (            <div className="playback-tab__file-page"> <SavedSongsPanel saves={saves.slice(0, maxVisibleSaves).map((s) => ({ filepath: s.path, saveName: s.filename.replace(/\.json$/i, ""), songName: s.song_name, timeStr: formatSaveTime(s.last_accessed), }))} onRefresh={() => void refreshSaves()} onOpenAll={() => openLoadDialog(null)} onSaveClick={(save) => openLoadDialog(save.filepath)} /> </div>          )}          {subTab === 1 && (            <div className="playback-tab__playback-page">
              <SongSettingsNote />              <div className="playback-tab__two-col">                <PerformanceCard                  config={globalConfig}                  onChange={updateGlobalConfig}                  onReset={() => updateGlobalConfig({ transpose: 0, pedal_style: "ai", pedal_before_humanize: true, hands_from_tracks: true })}                  fileHasPedal={engine.fileName ? engine.midiPedals > 0 : null}                />                <VelocityCard config={globalConfig} onChange={updateGlobalConfig} />
                <LiveDelayCard config={globalConfig} onChange={updateGlobalConfig} />
<OptionsCard                  config={globalConfig}                  onChange={updateGlobalConfig}                  onReset={() => updateGlobalConfig({ use_88_key_layout: false, countdown: true, countdown_seconds: 3, auto_focus_sober: true, release_pedal_on_start: false, debug_mode: false, velocity_keys: false, velocity_curve: 1, midi_connect: false })}                />              </div>              <TempoCard                tempo={globalConfig.tempo}                originalBpm={engine.originalBpm}                onTempoChange={(v) => updateGlobalConfig({ tempo: v })}              />              <PedalAiCard
                hasThresholds={engine.hasCompiledPedal && engine.aiCurves !== null}
                confidence={engine.pedalConfidence}
                generateEnabled={engine.hasCompiledNotes && config.pedal_style !== NO_PEDAL_STYLE}
                curves={{ on: config.pedal_curve_on, off: config.pedal_curve_off }}
                stats={engine.aiStats}
                onGenerate={engine.generatePedal}
                onCurvesChange={(curves) => updateConfig({ pedal_curve_on: curves.on, pedal_curve_off: curves.off })}
                onReset={() => {
                  const curves = engine.defaultAiCurves;
                  if (curves) updateConfig({ pedal_curve_on: curves.on, pedal_curve_off: curves.off });
                }}
              />            </div>          )}          {subTab === 2 && (            <div className="playback-tab__humanize-page">
              <SongSettingsNote />
              <HumanizeControls config={globalConfig} onChange={updateGlobalConfig} />            </div>          )}
      </TabPage>

      <ApplyToast
        visible={engine.configDirty}
        onApply={() => void engine.applyConfigChanges()}
        onDiscard={engine.discardConfigChanges}
      />

      {loadDialogOpen && (
        <LoadSaveDialog
          saves={saves.map(toSaveEntry)}
          initialSelected={loadDialogSelected}
          onCancel={() => setLoadDialogOpen(false)}
          onLoad={(save) => {
            setSongPath("");
            updateConfig({ tempo: save.tempo, use_88_key_layout: save.use88Key });
            void engine.resumeSave(save.filepath, save.saveName);
            setLoadDialogOpen(false);
          }}
          onLoadAndEdit={(save) => {
            void engine.loadSaveForEditing(save.filepath, save.saveName);
            setLoadDialogOpen(false);
          }}
          onRename={(filepath, newName) => void handleRenameSave(filepath, newName)}
          onDelete={(filepath) => void handleDeleteSave(filepath)}
        />
      )}
    </div>
  );
}
