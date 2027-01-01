import { announceTrackSelectionCancelled } from "./lib/trackSelectionEvents";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ThemeProvider, useTheme } from "./theme/ThemeProvider";
import {
  AppSettingsProvider,
  useAppSettings,
} from "./state/AppSettingsContext";
import {
  PlaybackConfigProvider,
  usePlaybackConfig,
} from "./state/PlaybackConfigContext";
import { LogProvider, useLog } from "./state/LogContext";
import {
  PlaybackEngineProvider,
  usePlaybackEngine,
} from "./state/PlaybackEngineContext";
import { SongImageProvider, useSongImage } from "./state/SongImageContext";
import { PlaylistsProvider, usePlaylists } from "./state/PlaylistsContext";
import { PlaylistPage } from "./pages/playlist/PlaylistPage";
import { GenerateSavesDialog } from "./dialogs/GenerateSavesDialog";
import { GeneratingSavesDialog } from "./dialogs/GeneratingSavesDialog";
import { usePlaylistPlayback } from "./pages/playlist/usePlaylistPlayback";
import { Sidebar } from "./components/Sidebar";
import { AppMenu } from "./components/AppMenu";
import { SongMenu } from "./components/SongMenu";
import { StatusIndicator } from "./components/StatusIndicator";
import { TextInput } from "./components/Field";
import { Button } from "./components/Button";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { pageTransition, type PageTransition } from "./lib/pageTransition";
import type { DrawerStack } from "./lib/drawerStack";
import { DrawerProvider } from "./state/DrawerContext";
import { VisualizerExtendProvider, VisualizerPanelProvider } from "./state/VisualizerPanelContext";
import { isVisualizerExtended, parseExtendMode, type VisualizerExtendMode } from "./lib/visualizerExtend";
import { VisualizerExtendControl } from "./components/VisualizerExtendControl";
import { measureRequiredWidth, visualizerPanelFits } from "./lib/visualizerPanelFit";
import { useOpenVisualizerOnPlay } from "./lib/useOpenVisualizerOnPlay";
import { useLoadFlow } from "./lib/useLoadFlow";
import { DRUM_CHANNEL, type TrackRow } from "./lib/partSelection";
import { TransportBar } from "./components/TransportBar";
import { FileHeader } from "./components/FileHeader";
import { HeartButton } from "./components/HeartButton";
import { VisualizerOptions } from "./components/VisualizerOptions";
import { EmptySongHeader } from "./components/EmptySongHeader";
import {
  TrackSelectionDialog,
  type HandRole,
} from "./dialogs/TrackSelectionDialog";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { PlaybackTab } from "./pages/playback/PlaybackTab";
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
import { AccessibilityPermissionDialog } from "./dialogs/AccessibilityPermissionDialog";
import { LegacyThresholdsDialog } from "./dialogs/LegacyThresholdsDialog";
import { AccessibilityNotice } from "./components/AccessibilityNotice";
import { useCollapsedWindowSize } from "./lib/useCollapsedWindowSize";
import { useKeyForwarding } from "./lib/useKeyForwarding";
import { useInteractionLock } from "./lib/useInteractionLock";
import { type PageId } from "./pages/pageIds";
import { HomePage } from "./pages/home/HomePage";
import { usePersistedState } from "./state/usePersistedState";
import { parseBoolean } from "./state/persistedParsers";
import "./App.css";
import "./styles/polish.css";

const PAGE_TITLES: Record<PageId, string> = {
  home: "Home",
  playback: "Playback",
  translator: "Translator",
  settings: "Settings",
  debug: "Debug",
  license: "About / License",
};

function trackRows(tracks: { index: number; name: string; instrument_name: string; note_count: number; is_drum: boolean }[]): TrackRow[] {
  return tracks.map((t) => ({
    index: t.index,
    name: t.name,
    instrument: t.instrument_name,
    noteCount: t.note_count,
    channel: t.is_drum ? DRUM_CHANNEL : 0,
  }));
}

function AppShell() {
  const [activePage, setActivePage] = useState<PageId>("home");
  const [isCollapsed, setIsCollapsed] = usePersistedState(
    "ui_collapsed",
    false,
    { parse: parseBoolean },
  );
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistedState(
    "ui_sidebar_collapsed",
    false,
    { parse: parseBoolean },
  );
  const [visualizerPanelOpen, setVisualizerPanelOpen] = usePersistedState(
    "ui_visualizer_panel",
    false,
    { parse: parseBoolean },
  );
  const [extendMode, setExtendMode] = usePersistedState<VisualizerExtendMode>(
    "ui_visualizer_extend_mode",
    "manual",
    { parse: parseExtendMode },
  );
  const [manualExtended, setManualExtended] = usePersistedState(
    "ui_visualizer_extended",
    false,
    { parse: parseBoolean },
  );
  function toggleSidebar() {
    const expanding = sidebarCollapsed;
    if (expanding && visualizerPanelOpen && !visualizerPanelFits(window.innerWidth, measureRequiredWidth())) {
      setVisualizerPanelOpen(false);
    }
    setSidebarCollapsed((c) => !c);
  }
  // The song picked in the sidebar. It is only shown (Info tab, with its Load MIDI button), never loaded.
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistId, setNewPlaylistId] = useState<string | null>(null);
  const selection = useMemo(() => (selectedSongId === null ? null : { songId: selectedSongId }), [selectedSongId]);
  const [songQuery, setSongQuery] = useState("");
  const [drawers, setDrawers] = useState<DrawerStack>([]);
  const [drawerLayer, setDrawerLayer] = useState<HTMLElement | null>(null);
  const [pageNav, setPageNav] = useState<{ page: PageId; transition: PageTransition }>({ page: activePage, transition: "none" });
  if (pageNav.page !== activePage) {
    setPageNav({ page: activePage, transition: pageTransition(pageNav.page, activePage) });
  }
  // Searching swaps the page for the results, so remember where the page was scrolled to.
  const searchBoxRef = useRef<HTMLDivElement>(null);
  // A picked song gets its own page on the Playback page, which replaces the loaded-song block.
  const songPageShown = selection !== null && activePage === "playback";
  const playlistPageShown = selectedPlaylistId !== null && activePage === "playback";
  function openSongPage(songId: string) {
    setSongQuery("");
    setSelectedPlaylistId(null);
    setSelectedSongId(songId);
    setActivePage("playback");
  }
  const pageContentRef = useRef<HTMLDivElement>(null);
  const savedScrollRef = useRef(0);
  const searchingNow = songQuery.trim() !== "";
  const wasSearchingRef = useRef(false);
  useLayoutEffect(() => {
    const el = pageContentRef.current;
    if (!el) return;
    if (searchingNow && !wasSearchingRef.current) {
      el.scrollTop = 0;
    } else if (!searchingNow && wasSearchingRef.current) {
      el.scrollTop = savedScrollRef.current;
    }
    wasSearchingRef.current = searchingNow;
  }, [searchingNow]);
  const [translatorImport, setTranslatorImport] = useState(false);
  const fromTextShown = translatorImport && activePage === "translator";
  const [fromTextTitle, setFromTextTitle] = useState("");
  const [fromTextImage, setFromTextImage] = useState<string | null>(null);
  const [trackSelectionOpen, setTrackSelectionOpen] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const { appendLog } = useLog();
  const { theme } = useTheme();
  useCollapsedWindowSize(isCollapsed, windowRef, appendLog);
  useKeyForwarding();
  const {
    opacity,
    showStatusText,
    switchToVisualizerOnPlay,
    showUpdatePrompt,
    resolveUpdatePrompt,
    updateAvailable,
    dismissUpdateAvailable,
  } = useAppSettings();
  const visualizerPanel = {
    open: visualizerPanelOpen,
    toggle: () => setVisualizerPanelOpen((open) => !open),
  };
  const engine = usePlaybackEngine();
  const playbackRunning = engine.isPlaying && !engine.isPaused;
  const visualizerExtended = isVisualizerExtended({
    mode: extendMode,
    manualExtended,
    playing: playbackRunning,
    panelOpen: visualizerPanelOpen,
  });
  const visualizerExtend = {
    mode: extendMode,
    extended: visualizerExtended,
    // Pressing the button by hand overrides AUTO, so it leaves AUTO and keeps what the person asked for.
    toggleExtend: () => {
      setExtendMode("manual");
      setManualExtended(!visualizerExtended);
    },
    toggleAuto: () => {
      if (extendMode === "auto") {
        setExtendMode("manual");
        setManualExtended(visualizerExtended);
      } else {
        setExtendMode("auto");
      }
    },
  };
  const [playRequested, setPlayRequested] = useState(false);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const flowLoadedNotes = useRef(false);
  const loadFlow = useLoadFlow({
    setStack: setDrawers,
    onPartsConfirmed: (selection) => {
      if (selection.length === 0) return;
      flowLoadedNotes.current = true;
      void engineRef.current.ensureNotes(selection, false);
    },
    onFinish: (selection) => {
      flowLoadedNotes.current = false;
      if (playlistPlayer.generation.handleFlowFinish(selection)) return;
      void engineRef.current.ensureNotes(selection, true).then((compiled) => {
        if (compiled) setPlayRequested(true);
      });
    },
    onCancel: () => {
      if (flowLoadedNotes.current) {
        flowLoadedNotes.current = false;
        void engineRef.current.clearSong();
      }
      playlistPlayer.generation.abort();
      announceTrackSelectionCancelled();
    },
  });
  useEffect(() => {
    if (!playRequested) return;
    setPlayRequested(false);
    void engine.play();
  }, [playRequested]);
  const playlistPlayer = usePlaylistPlayback({
    engine,
    requestPlay: () => setPlayRequested(true),
    loadFlow: {
      expect: () => loadFlow.expect(),
      dismiss: () => loadFlow.dismiss(),
      label: (text) => loadFlow.setFinishLabel(text),
      active: loadFlow.pending || loadFlow.flow !== null,
    },
    appendLog,
    playlists: usePlaylists(),
  });
  const songImage = useSongImage();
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

  const drawerOverlay = drawers.length > 0 || loadFlow.pending;
  // The engine's own dialogs (errors, permission) keep working, so they lift the lock while they show.
  const uiLocked = useInteractionLock(
    playbackRunning,
    engine.blockedInput !== null ||
      engine.loadError !== null ||
      engine.playbackError !== null ||
      engine.accessibilityMissing ||
      engine.legacyThresholdNotice,
  );
  useOpenVisualizerOnPlay({
    running: playbackRunning,
    enabled: switchToVisualizerOnPlay,
    panelOpen: visualizerPanelOpen,
    canOpen: () => sidebarCollapsed || visualizerPanelFits(window.innerWidth, measureRequiredWidth()),
    open: () => setVisualizerPanelOpen(true),
  });

  useEffect(() => {
    if (engine.tracks.length > 0 && engine.parts.length === 0) {
      if (!loadFlow.startIfExpected(trackRows(engine.tracks)) && playlistPlayer.generation.job === null) setTrackSelectionOpen(true);
    }
  }, [engine.tracks]);

  useEffect(() => {
    if (uiLocked && loadFlow.flow) loadFlow.cancel();
  }, [uiLocked]);

  useEffect(() => {
    if (engine.loadError !== null) loadFlow.dismiss();
  }, [engine.loadError]);

  async function confirmTrackSelection(
    selection: { index: number; role: HandRole }[],
  ) {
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
  const statusLabel = {
    unloaded: "NO MIDI",
    loaded: "NO PEDAL",
    loading: "GEN PEDAL",
    ready: "READY",
  }[status];

  return (
    <DrawerProvider value={{ stack: drawers, setStack: setDrawers, loadFlow, layer: drawerLayer }}>
    <VisualizerPanelProvider value={visualizerPanel}>
    <VisualizerExtendProvider value={visualizerExtend}>
    <div
      ref={windowRef}
      className={`app-window${isCollapsed ? " app-window--collapsed" : ""}${uiLocked ? " app-window--locked" : ""}`}
      aria-busy={uiLocked || undefined}
      style={{ opacity: opacity / 100 }}
    >
      {!isCollapsed && (
        <div className="app-topbar" inert={uiLocked || drawerOverlay}>
          <AppMenu
            activePage={activePage}
            onHome={() => {
              setTranslatorImport(false);
              setSelectedSongId(null);
              setSelectedPlaylistId(null);
              setSongQuery("");
              setActivePage("home");
            }}
            onNavigate={(page) => {
              setTranslatorImport(false);
              setSelectedSongId(null);
              setSelectedPlaylistId(null);
              setActivePage(page);
            }}
          />
          <div ref={searchBoxRef} className="app-topbar__search">
            <MagnifyingGlassIcon className="app-topbar__search-icon" weight="regular" aria-hidden="true" />
            <TextInput
              aria-label="Search songs"
              placeholder="Search"
              value={songQuery}
              onChange={(e) => setSongQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSongQuery("");
              }}
            />
            {songQuery !== "" && (
              <Button
                variant="icon"
                subtle
                glow
                size="md"
                className="app-topbar__search-clear"
                aria-label="Clear search"
                title="Clear search"
                onClick={() => {
                  setSongQuery("");
                  searchBoxRef.current?.querySelector("input")?.focus();
                }}
              >
                <XIcon weight="regular" />
              </Button>
            )}
          </div>
          <StatusIndicator
            status={status}
            label={statusLabel}
            showLabel={showStatusText}
          />
        </div>
      )}

      {!isCollapsed && (
        <div className={`app-body${visualizerExtended ? " app-body--visualizer-extended" : ""}`} inert={uiLocked}>
          <Sidebar
            inert={drawerOverlay}
            collapsed={sidebarCollapsed}
            onToggle={toggleSidebar}
            onFromText={() => {
              setTranslatorImport(true);
              setActivePage("translator");
            }}
            selectedSongId={selection?.songId ?? null}
            onSelectSong={(songId) => {
              setSelectedPlaylistId(null);
              setSelectedSongId(songId);
              setActivePage("playback");
            }}
            selectedPlaylistId={selectedPlaylistId}
            onSelectPlaylist={(playlistId, created = false) => {
              setNewPlaylistId(created ? playlistId : null);
              setSongQuery("");
              setSelectedSongId(null);
              setSelectedPlaylistId(playlistId);
              setActivePage("playback");
            }}
          />
          <div className={`app-page-area${sidebarCollapsed ? " app-page-area--wide" : ""}`}>
                        {engine.accessibilityNotice && (
              <AccessibilityNotice onDismiss={engine.dismissAccessibilityNotice} />
            )}
            {songQuery.trim() === "" && activePage === "playback" && !songPageShown && !playlistPageShown && <FileHeader content />}
            {songQuery.trim() === "" && fromTextShown && (
              <EmptySongHeader
                title={fromTextTitle}
                image={fromTextImage}
                onTitleChange={setFromTextTitle}
                onImageChange={setFromTextImage}
              />
            )}
            <div
              ref={pageContentRef}
              data-transition={pageNav.transition}
              className={`app-page-content${songPageShown && songQuery.trim() === "" ? " app-page-content--song" : ""}`}
              onScroll={(e) => {
                if (!searchingNow) savedScrollRef.current = e.currentTarget.scrollTop;
              }}
            >
              {songQuery.trim() !== "" ? (
                <PlaybackTab
                  selection={null}
                  searchQuery={songQuery}
                  onFolderOpened={openSongPage}
                />
              ) : activePage === "home" ? (
                <HomePage
                  onOpenSong={openSongPage}
                  onBrowseLibrary={() => {
                    setSelectedSongId(null);
                    setSelectedPlaylistId(null);
                    setActivePage("playback");
                  }}
                  onNewFromText={() => {
                    setTranslatorImport(true);
                    setActivePage("translator");
                  }}
                />
              ) : playlistPageShown && selectedPlaylistId !== null ? (
                <>
                  <PlaylistPage
                    key={selectedPlaylistId}
                    renameOnOpen={newPlaylistId === selectedPlaylistId}
                    playlistId={selectedPlaylistId}
                    player={playlistPlayer}
                    onDeleted={() => setSelectedPlaylistId(null)}
                    refreshKey={engine.saveCount}
                  />
                  <PlaybackTab drawersOnly />
                </>
              ) : activePage === "playback" ? (
                <PlaybackTab selection={selection} onFolderOpened={openSongPage} />
              ) : activePage === "settings" ? (
                <SettingsTab />
              ) : activePage === "translator" ? (
                <TranslatorTab
                  forceImport={translatorImport}
                  songTitle={fromTextTitle}
                  songImage={fromTextImage}
                  onSongSaved={(songId) => {
                    setFromTextTitle("");
                    setFromTextImage(null);
                    openSongPage(songId);
                  }}
                />
              ) : activePage === "debug" ? (
                <DebugTab />
              ) : activePage === "license" ? (
                <LicenseTab />
              ) : (
                <PlaceholderPage title={PAGE_TITLES[activePage]} />
              )}
            </div>
          </div>
          {visualizerPanelOpen && (
            <aside className="visualizer-panel" aria-label="Visualizer">
              <VisualizerOptions />
              <VisualizerExtendControl />
              <Button
                variant="icon"
                subtle
                glow
                size="md"
                className="visualizer-panel__close"
                aria-label="Close visualizer"
                title="Close visualizer"
                onClick={visualizerPanel.toggle}
              >
                <XIcon weight="regular" />
              </Button>
              <div className="visualizer-panel__content">
                <VisualizerTab />
              </div>
            </aside>
          )}
        </div>
      )}

      {isCollapsed && (
        <div className="app-locked-wrap" inert={uiLocked || drawerOverlay}>
          <FileHeader />
        </div>
      )}

      <TransportBar
        locked={uiLocked}
        inert={drawerOverlay}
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
        songTitle={engine.fileName}
        songImage={songImage.image}
        songHeart={<HeartButton />}
        songMenu={<SongMenu onEditTrackSelection={() => setTrackSelectionOpen(true)} />}
        onScrub={(time) => void engine.seek(time)}
        onPlayPause={() => {
          if (engine.isPlaying) void engine.togglePause();
          else void engine.play();
        }}
        onSeekStart={() => void engine.seek(0)}
        onSeekEnd={() => void engine.seek(engine.totalDuration)}
        onToggleCollapsed={() => setIsCollapsed((c) => !c)}
      />

      {trackSelectionOpen && (
        <TrackSelectionDialog
          tracks={trackRows(engine.tracks)}
          onCancel={() => {
            setTrackSelectionOpen(false);
            announceTrackSelectionCancelled();
          }}
          onConfirm={confirmTrackSelection}
        />
      )}

      <div
        ref={setDrawerLayer}
        className="drawer-layer"
        data-sidebar={sidebarCollapsed ? "collapsed" : undefined}
        inert={uiLocked}
      />

      {playlistPlayer.prompt && (
        <GenerateSavesDialog
          prompt={playlistPlayer.prompt}
          onSetUp={() => void playlistPlayer.confirmPrompt()}
          onPlaySaved={playlistPlayer.playSavedOnly}
          onCancel={playlistPlayer.dismissPrompt}
        />
      )}
      {playlistPlayer.generation.progress !== null && !playlistPlayer.generation.awaitingFlow && (
        <GeneratingSavesDialog progress={playlistPlayer.generation.progress} onCancel={playlistPlayer.generation.cancel} />
      )}
      {engine.blockedInput !== null && (
        <BlockedInputDialog
          message={engine.blockedInput}
          onDismiss={engine.dismissBlockedInput}
        />
      )}
      {engine.loadError !== null && (
        <LoadFailedDialog
          message={engine.loadError}
          onDismiss={engine.dismissLoadError}
        />
      )}
      {engine.playbackError !== null && (
        <PlaybackFailedDialog
          message={engine.playbackError}
          onDismiss={engine.dismissPlaybackError}
        />
      )}
      {engine.accessibilityMissing && (
        <AccessibilityPermissionDialog onDismiss={engine.dismissAccessibilityMissing} />
      )}
      {engine.legacyThresholdNotice && (
        <LegacyThresholdsDialog
          onDismiss={engine.dismissLegacyThresholdNotice}
        />
      )}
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
    </VisualizerExtendProvider>
    </VisualizerPanelProvider>
    </DrawerProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <LogProvider>
        <AppSettingsProvider>
          <PlaybackConfigProvider>
            <PlaybackEngineProvider>
              <SongImageProvider>
                <PlaylistsProvider>
                  <AppShell />
                </PlaylistsProvider>
              </SongImageProvider>
            </PlaybackEngineProvider>
          </PlaybackConfigProvider>
        </AppSettingsProvider>
      </LogProvider>
    </ThemeProvider>
  );
}

export default App;
