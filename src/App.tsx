import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { liveWake } from "./lib/liveMidi";
import { ThemeProvider, useTheme } from "./theme/ThemeProvider";
import { AppSettingsProvider, useAppSettings } from "./state/AppSettingsContext";
import { PlaybackConfigProvider, usePlaybackConfig } from "./state/PlaybackConfigContext";
import { LogProvider, useLog } from "./state/LogContext";
import { PlaybackEngineProvider, usePlaybackEngine } from "./state/PlaybackEngineContext";
import { PlaylistProvider, usePlaylist } from "./state/PlaylistContext";
import { PlaylistTab } from "./pages/playlist/PlaylistTab";
import { TopBar } from "./components/TopBar";
import { Backdrop } from "./components/Backdrop";
import { Toasts } from "./components/Toasts";
import { LibraryPanel } from "./components/LibraryPanel";
import { QueuePanel, type QueueTab } from "./components/QueuePanel";
import { ResizeHandle } from "./components/ResizeHandle";
import { TransportBar } from "./components/TransportBar";
import { FileHeader } from "./components/FileHeader";
import { FileDrop } from "./components/FileDrop";
import { TrackSelectionDialog, type HandRole } from "./dialogs/TrackSelectionDialog";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { PlaybackTab } from "./pages/playback/PlaybackTab";
import { LivePage } from "./pages/live/LivePage";
import { VisualizerTab } from "./pages/visualizer/VisualizerTab";
import { SettingsTab } from "./pages/settings/SettingsTab";
import { TranslatorTab } from "./pages/translator/TranslatorTab";
import { DebugTab } from "./pages/debug/DebugTab";
import { LicenseTab } from "./pages/license/LicenseTab";
import { UpdateCheckPrompt } from "./dialogs/UpdateCheckPrompt";
import { UpdateAvailableModal } from "./dialogs/UpdateAvailableModal";
import { BlockedInputDialog } from "./dialogs/BlockedInputDialog";
import { LoadFailedDialog } from "./dialogs/LoadFailedDialog";
import { PlaybackFailedDialog } from "./dialogs/PlaybackFailedDialog";
import { LegacyThresholdsDialog } from "./dialogs/LegacyThresholdsDialog";
import { useCollapsedWindowSize } from "./lib/useCollapsedWindowSize";
import { useKeyForwarding } from "./lib/useKeyForwarding";
import { PAGE_IDS, type PageId } from "./pages/pageIds";
import { usePersistedState } from "./state/usePersistedState";
import { parseBoolean, parseNumberInRange, parseOneOf } from "./state/persistedParsers";
import "./App.css";

const LIBRARY_WIDTH = { min: 160, max: 360, initial: 210 };
const QUEUE_WIDTH = { min: 180, max: 380, initial: 240 };
/** Below this the two side panels would leave the middle too narrow. */
const ROOM_FOR_QUEUE = 1000;

const PAGE_TITLES: Record<PageId, string> = {
  playback: "Playback",
  visualizer: "Visualizer",
  live: "Live",
  playlist: "Playlist",
  translator: "Translator",
  settings: "Settings",
  debug: "Debug",
  license: "About / License",
};

function AppShell() {
  const [activePage, setActivePage] = usePersistedState<PageId>("ui_active_page", "playlist", {
    parse: parseOneOf(PAGE_IDS),
  });
  const [isCollapsed, setIsCollapsed] = usePersistedState("ui_collapsed", false, { parse: parseBoolean });
  const [trackSelectionOpen, setTrackSelectionOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = usePersistedState("ui_library_open", true, { parse: parseBoolean });
  const [queueOpen, setQueueOpen] = usePersistedState("ui_queue_open", window.innerWidth >= ROOM_FOR_QUEUE, {
    parse: parseBoolean,
  });
  const [libraryWidth, setLibraryWidth] = usePersistedState("ui_library_width", LIBRARY_WIDTH.initial, {
    parse: parseNumberInRange(LIBRARY_WIDTH.min, LIBRARY_WIDTH.max),
  });
  const [queueWidth, setQueueWidth] = usePersistedState("ui_queue_width", QUEUE_WIDTH.initial, {
    parse: parseNumberInRange(QUEUE_WIDTH.min, QUEUE_WIDTH.max),
  });
  const [libraryCollapsed, setLibraryCollapsed] = usePersistedState("ui_library_collapsed", false, { parse: parseBoolean });
  const [backdrop, setBackdrop] = usePersistedState("ui_backdrop", true, { parse: parseBoolean });
  const [queueTab, setQueueTab] = useState<QueueTab>("queue");
  const windowRef = useRef<HTMLDivElement>(null);
  const { appendLog } = useLog();
  const { theme } = useTheme();
  useCollapsedWindowSize(isCollapsed, windowRef, appendLog);
  useKeyForwarding();
  const {
    opacity,
    showStatusText,
    showTimeline,
    showPiano,
    switchToVisualizerOnPlay,
    showUpdatePrompt,
    resolveUpdatePrompt,
    updateAvailable,
    dismissUpdateAvailable,
  } = useAppSettings();
  const engine = usePlaybackEngine();
  const playlist = usePlaylist();
  const { config } = usePlaybackConfig();

  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCollapsed((c) => !c);
      }
    }
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, []);

  const playbackRunning = engine.isPlaying && !engine.isPaused;
  const visualizerAvailableRef = useRef(showTimeline || showPiano);
  visualizerAvailableRef.current = showTimeline || showPiano;
  const switchOnPlayRef = useRef(switchToVisualizerOnPlay);
  switchOnPlayRef.current = switchToVisualizerOnPlay;
  const wasRunningRef = useRef(false);

  useEffect(() => {
    if (playbackRunning && !wasRunningRef.current && switchOnPlayRef.current && visualizerAvailableRef.current) {
      setActivePage("visualizer");
    }
    wasRunningRef.current = playbackRunning;
  }, [playbackRunning, setActivePage]);

  // The first key played after a silence brings the Live page up.
  const wake = useSyncExternalStore(liveWake.subscribe, liveWake.get);
  const seenWake = useRef(wake);
  useEffect(() => {
    if (wake === seenWake.current) return;
    seenWake.current = wake;
    setActivePage("live");
  }, [wake, setActivePage]);

  useEffect(() => {
    if (engine.tracks.length > 0 && engine.parts.length === 0) setTrackSelectionOpen(true);
  }, [engine.tracks]);

  async function confirmTrackSelection(selection: { index: number; role: HandRole }[]) {
    await engine.confirmTrackSelection(selection);
    setTrackSelectionOpen(false);
  }

  const status = !engine.fileName
    ? "unloaded"
    : config.pedal_style === "none"
      ? "ready"
      : engine.isGeneratingPedal
        ? "loading"
        : engine.hasCompiledPedal
          ? "ready"
          : "loaded";
  const statusLabel = { unloaded: "NO MIDI", loaded: "NO PEDAL", loading: "GEN PEDAL", ready: "READY" }[status];

  return (
    <div ref={windowRef} className={`app-window${isCollapsed ? " app-window--collapsed" : ""}`} style={{ opacity: opacity / 100 }}>
      {!isCollapsed && (
        <>
        {backdrop && <Backdrop />}
        <TopBar
          activePage={activePage}
          onNavigate={setActivePage}
          visualizerDisabled={!showTimeline && !showPiano}
          libraryOpen={libraryOpen}
          onToggleLibrary={() => setLibraryOpen((o) => !o)}
          queueOpen={queueOpen}
          onToggleQueue={() => setQueueOpen((o) => !o)}
          backdrop={backdrop}
          onToggleBackdrop={() => setBackdrop((b) => !b)}
        />
        <div className="app-body">
          {libraryOpen && (
            <>
              <LibraryPanel
                width={libraryWidth}
                collapsed={libraryCollapsed}
                onToggleCollapsed={() => setLibraryCollapsed((c) => !c)}
                onOpen={() => setActivePage("playlist")}
              />
              {!libraryCollapsed && (
                <ResizeHandle label="Resize library" side="left" width={libraryWidth} {...LIBRARY_WIDTH} onResize={setLibraryWidth} />
              )}
            </>
          )}
          <div className="app-page-area">
            <div className="app-page-content">
              {activePage === "playback" ? (
                <PlaybackTab onEditTrackSelection={() => setTrackSelectionOpen(true)} />
              ) : activePage === "visualizer" ? (
                <VisualizerTab />
              ) : activePage === "live" ? (
                <LivePage />
              ) : activePage === "playlist" ? (
                <PlaylistTab />
              ) : activePage === "settings" ? (
                <SettingsTab />
              ) : activePage === "translator" ? (
                <TranslatorTab />
              ) : activePage === "debug" ? (
                <DebugTab />
              ) : activePage === "license" ? (
                <LicenseTab />
              ) : (
                <PlaceholderPage title={PAGE_TITLES[activePage]} />
              )}
            </div>
          </div>
          {queueOpen && (
            <>
              <ResizeHandle label="Resize queue" side="right" width={queueWidth} {...QUEUE_WIDTH} onResize={setQueueWidth} />
              <QueuePanel width={queueWidth} tab={queueTab} onTab={setQueueTab} />
            </>
          )}
        </div>
        </>
      )}

      <Toasts />
      <FileDrop />
      <TransportBar
        leading={<FileHeader />}
        isPlaying={engine.isPlaying && !engine.isPaused}
        clock={engine.clock}
        totalTime={engine.totalDuration}
        isCollapsed={isCollapsed}
        status={status}
        statusLabel={statusLabel}
        showStatusText={showStatusText}
        playEnabled={engine.hasCompiledNotes}
        image={theme.image}
        imageZoom={theme.imageZoom}
        imageX={theme.imageX}
        imageY={theme.imageY}
        onScrub={(time) => void engine.seek(time)}
        onPlayPause={() => {
          if (engine.isPlaying) void engine.togglePause();
          else void engine.play();
        }}
        onStop={() => void engine.stop()}
        // In a playlist the outer buttons change song; the first few seconds in, "back" restarts.
        onSeekStart={() => {
          if (playlist.active && engine.clock.time() < 3) playlist.previous();
          else void engine.seek(0);
        }}
        onSeekEnd={() => {
          if (playlist.canSkip) playlist.next();
          else void engine.seek(engine.totalDuration);
        }}
        onToggleCollapsed={() => setIsCollapsed((c) => !c)}
      />

      {trackSelectionOpen && (
        <TrackSelectionDialog
          tracks={engine.tracks.map((t) => ({
            index: t.index,
            name: t.name,
            instrument: t.instrument_name,
            noteCount: t.note_count,
            channel: t.is_drum ? 9 : 0,
          }))}
          onCancel={() => setTrackSelectionOpen(false)}
          onConfirm={confirmTrackSelection}
        />
      )}

      {engine.blockedInput !== null && (
        <BlockedInputDialog message={engine.blockedInput} onDismiss={engine.dismissBlockedInput} />
      )}
      {engine.loadError !== null && <LoadFailedDialog message={engine.loadError} onDismiss={engine.dismissLoadError} />}
      {engine.playbackError !== null && (
        <PlaybackFailedDialog message={engine.playbackError} onDismiss={engine.dismissPlaybackError} />
      )}
      {engine.legacyThresholdNotice && <LegacyThresholdsDialog onDismiss={engine.dismissLegacyThresholdNotice} />}
      {showUpdatePrompt && <UpdateCheckPrompt onChoice={resolveUpdatePrompt} />}
      {updateAvailable && (
        <UpdateAvailableModal
          currentVersion={updateAvailable.currentVersion}
          latestVersion={updateAvailable.tag}
          releasesUrl={updateAvailable.url}
          onDismiss={dismissUpdateAvailable}
        />
      )}
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <LogProvider>
        <AppSettingsProvider>
          <PlaybackConfigProvider>
            <PlaybackEngineProvider>
              <PlaylistProvider>
                <AppShell />
              </PlaylistProvider>
            </PlaybackEngineProvider>
          </PlaybackConfigProvider>
        </AppSettingsProvider>
      </LogProvider>
    </ThemeProvider>
  );
}

export default App;
