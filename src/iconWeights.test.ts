import { describe, expect, it } from "vitest";

const ICON_TAG = /<([A-Z]\w*Icon)\b([^>]*?)\/?>/gs;
const FILL_WEIGHT = /weight="fill"/;
const BOLD_WEIGHT = /weight="bold"/;
const BOLD_ICONS = ["ListIcon"];
const X_ICONS = ["XIcon", "XSquareIcon", "XCircleIcon"];
const X_WEIGHT = /weight="(regular|bold)"/;
const REGULAR_ICONS = ["CaretLeftIcon", "CaretDoubleLeftIcon", "CaretDoubleRightIcon", "ListIcon", "DotsThreeVerticalIcon", "DotsThreeIcon", "ExportIcon", "PlaylistIcon"];
const REGULAR_ICONS_BY_FILE: Record<string, string[]> = {
  "/src/pages/playback/SavedSongsPanel.tsx": ["PlusIcon", "SmileyMehIcon"],
  "/src/pages/playback/HumanizeSavedPresets.tsx": ["PlusIcon"],
  "/src/dialogs/AddToPlaylistDialog.tsx": ["PlusIcon"],
  "/src/dialogs/ThemeDialog.tsx": ["PlusSquareIcon"],
  "/src/pages/playback/HumanizePresetsCard.tsx": ["PlusIcon"],
  "/src/pages/playlist/PlaylistPage.tsx": ["PlusIcon"],
  "/src/components/Sidebar.tsx": ["PlusIcon", "TextboxIcon", "MagnifyingGlassIcon"], // TextboxIcon: the "From text" menu item, regular weight
  "/src/App.tsx": ["MagnifyingGlassIcon", "XIcon"],
  "/src/components/SongMenu.tsx": ["FolderOpenIcon", "FloppyDiskIcon", "ListBulletsIcon", "EjectIcon"], // the transport menu: every item has a regular icon
  "/src/pages/playback/SongOptionsMenu.tsx": ["ImageIcon", "PencilSimpleIcon", "FolderOpenIcon", "TrashIcon", "ListPlusIcon"], // the song page's edit menu: regular
  "/src/pages/playback/PedalThresholds.tsx": ["PencilSimpleIcon"],
  "/src/pages/playback/SaveTrackRow.tsx": ["InfoIcon", "HeartIcon", "PushPinIcon"],
  "/src/pages/playback/SaveRowMenu.tsx": ["PlayIcon", "SlidersHorizontalIcon", "PencilSimpleIcon", "TrashIcon"], // the save row menu: regular, like the other menus // the save rows: regular; the heart and the pin are fill when on
  "/src/components/VisualizerOptions.tsx": ["ArrowDownIcon"], // the horizontal scrolling toggle: regular, as asked
  "/src/pages/playback/PlaybackTab.tsx": ["CaretLeftIcon"], // the Custom humanization back button's caret: regular, as asked
  "/src/components/ScrollCarets.tsx": ["CaretRightIcon"],
  "/src/components/LoadFlowFooter.tsx": ["CaretRightIcon"], // the Next button's caret: regular, as asked
  "/src/pages/playback/SongPage.tsx": ["WaveformIcon", "WaveformSlashIcon"], // the visualizer toggle next to Play: regular, as asked; the slash while the panel is open
  "/src/components/HeartButton.tsx": ["HeartIcon"], // not hearted: regular; hearted: fill
};
const TEST_FILE = /\.test\.tsx$/;

const sources = import.meta.glob<string>("/src/**/*.tsx", { query: "?raw", import: "default", eager: true });

describe("icon weights", () => {
  it("every Phosphor icon in the app is drawn in the fill weight", () => {
    const wrong: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      if (TEST_FILE.test(file)) continue;
      for (const match of text.matchAll(ICON_TAG)) {
        const [, name, attributes] = match;
        if (X_ICONS.includes(name)) continue;
        if (BOLD_ICONS.includes(name) && BOLD_WEIGHT.test(attributes)) continue;
        if (REGULAR_ICONS.includes(name)) continue;
        if (REGULAR_ICONS_BY_FILE[file]?.includes(name)) continue;
        if (!FILL_WEIGHT.test(attributes)) wrong.push(`${file}: <${name} ${attributes.trim()} />`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("actually scans the component files", () => {
    const scanned = Object.keys(sources).filter((file) => !TEST_FILE.test(file));
    expect(scanned.length).toBeGreaterThan(20);
    expect(scanned.some((file) => file.endsWith("/components/TransportBar.tsx"))).toBe(true);
  });
});

describe("X icons", () => {
  it("are always drawn in the regular or bold weight, never in fill, with the weight written out", () => {
    const xIcons: string[] = [];
    const wrong: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      if (TEST_FILE.test(file)) continue;
      for (const match of text.matchAll(ICON_TAG)) {
        const [, name, attributes] = match;
        if (!X_ICONS.includes(name)) continue;
        xIcons.push(file);
        if (!X_WEIGHT.test(attributes)) wrong.push(`${file}: <${name} ${attributes.trim()} />`);
      }
    }
    expect(xIcons.length).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it("keeps the not-supported platform marks bold", () => {
    const text = sources["/src/components/PlatformIcons.tsx"];
    const marks = [...text.matchAll(ICON_TAG)].filter((m) => m[1] === "XIcon");
    expect(marks.length).toBe(2);
    expect(marks.every((m) => BOLD_WEIGHT.test(m[2]))).toBe(true);
  });
});
