import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridgeSource: string = Object.values(
  import.meta.glob<string>("/src-tauri/src/managers/online_midi/bridge.js", { query: "?raw", import: "default", eager: true }),
)[0];
const SCORE_PATH = "/user/123/scores/456";
const SCORE_URL = `https://musescore.com${SCORE_PATH}`;
const RESTORE_MS = 50;
const POLL_MS = 100;
const MAX_WAIT_MS = 1000;
const ORIGINAL_TITLE = "Canon in D | MuseScore";

const config = {
  titlePrefix: "humidi-score:",
  scorePathPattern: "/scores/\\d+/?$",
  hosts: ["musescore.com"],
  restoreMs: RESTORE_MS,
  pollMs: POLL_MS,
  maxWaitMs: MAX_WAIT_MS,
  midiLabel: "MIDI",
  buttonId: "humidi-download",
  buttonCss: "position:fixed",
  labels: {
    idle: "Download MIDI to HuMidi",
    busy: "Preparing MIDI...",
    done: "Saved to your HuMidi library",
    failed: "Could not download this MIDI",
    missing: "No MIDI download found on this page",
  },
};

interface Bridge {
  install: () => void;
  announce: () => void;
  isScorePage: () => boolean;
}

function load(overrides: Partial<typeof config> = {}, location = { hostname: "musescore.com", pathname: SCORE_PATH, origin: "https://musescore.com" }): Bridge {
  const factory = new Function(`return ${bridgeSource}`)() as (c: unknown, w: unknown) => Bridge;
  const fakeWindow = { document, location, setTimeout, clearTimeout };
  return factory({ ...config, ...overrides }, fakeWindow);
}

function addMeta(property: string, content: string) {
  const meta = document.createElement("meta");
  meta.setAttribute("property", property);
  meta.setAttribute("content", content);
  document.head.appendChild(meta);
}

function addLibreScoreButtons(...labels: string[]) {
  labels.forEach((label) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", () => button.setAttribute("data-clicked", "yes"));
    document.body.appendChild(button);
  });
}

function titles(): string[] {
  const seen: string[] = [];
  const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, "title")!;
  Object.defineProperty(document, "title", {
    configurable: true,
    get() {
      return descriptor.get!.call(document);
    },
    set(value: string) {
      seen.push(value);
      descriptor.set!.call(document, value);
    },
  });
  return seen;
}

beforeEach(() => {
  vi.useFakeTimers();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
  document.title = ORIGINAL_TITLE;
});

afterEach(() => {
  vi.useRealTimers();
  delete (document as unknown as Record<string, unknown>).title;
});

describe("isScorePage", () => {
  it("is true on a musescore score page", () => {
    expect(load().isScorePage()).toBe(true);
  });

  it("is true with a trailing slash", () => {
    expect(load({}, { hostname: "musescore.com", pathname: `${SCORE_PATH}/`, origin: "https://musescore.com" }).isScorePage()).toBe(true);
  });

  it("is false on the search page and other pages", () => {
    expect(load({}, { hostname: "musescore.com", pathname: "/sheetmusic", origin: "https://musescore.com" }).isScorePage()).toBe(false);
    expect(load({}, { hostname: "musescore.com", pathname: "/user/123", origin: "https://musescore.com" }).isScorePage()).toBe(false);
  });

  it("is false on another site even with a score-shaped path", () => {
    expect(load({}, { hostname: "example.com", pathname: SCORE_PATH, origin: "https://example.com" }).isScorePage()).toBe(false);
  });
});

describe("announce", () => {
  it("puts the link and author in the title, then puts the page title back", () => {
    addMeta("musescore:author", "Jane Composer");
    const seen = titles();
    load().announce();
    const announced = seen[0];
    expect(announced.startsWith(config.titlePrefix)).toBe(true);
    expect(JSON.parse(announced.slice(config.titlePrefix.length))).toEqual({ url: SCORE_URL, author: "Jane Composer" });
    expect(document.title).toBe(announced);
    vi.advanceTimersByTime(RESTORE_MS);
    expect(document.title).toBe(ORIGINAL_TITLE);
  });

  it("announces a null author when the page has none", () => {
    const seen = titles();
    load().announce();
    expect(JSON.parse(seen[0].slice(config.titlePrefix.length))).toEqual({ url: SCORE_URL, author: null });
  });

  it("announcing twice in a row still restores the real title", () => {
    const bridge = load();
    bridge.announce();
    bridge.announce();
    vi.advanceTimersByTime(RESTORE_MS);
    expect(document.title).toBe(ORIGINAL_TITLE);
  });
});

describe("install", () => {
  it("adds one download button on a score page", () => {
    const bridge = load();
    bridge.install();
    bridge.install();
    const buttons = document.querySelectorAll(`#${config.buttonId}`);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe(config.labels.idle);
  });

  it("adds nothing on a page that is not a score", () => {
    load({}, { hostname: "musescore.com", pathname: "/sheetmusic", origin: "https://musescore.com" }).install();
    expect(document.getElementById(config.buttonId)).toBeNull();
  });

  it("clicking announces the score and then clicks the MIDI download of dl-librescore", () => {
    addMeta("musescore:author", "Jane Composer");
    addLibreScoreButtons("Download PDF", "Download MIDI", "Download MP3");
    const seen = titles();
    load().install();
    (document.getElementById(config.buttonId) as HTMLButtonElement).click();
    expect(seen[0].startsWith(config.titlePrefix)).toBe(true);
    const [pdf, midi, mp3] = Array.from(document.querySelectorAll("button[data-clicked], button")).filter(
      (b) => b.id !== config.buttonId,
    );
    expect(midi.getAttribute("data-clicked")).toBe("yes");
    expect(pdf.getAttribute("data-clicked")).toBeNull();
    expect(mp3.getAttribute("data-clicked")).toBeNull();
    expect(document.getElementById(config.buttonId)!.textContent).toBe(config.labels.busy);
  });

  it("waits for the MIDI button to appear", () => {
    load().install();
    (document.getElementById(config.buttonId) as HTMLButtonElement).click();
    vi.advanceTimersByTime(POLL_MS * 2);
    addLibreScoreButtons("Download MIDI");
    vi.advanceTimersByTime(POLL_MS);
    expect(document.querySelector("button[data-clicked]")).not.toBeNull();
  });

  it("gives up with a message when the MIDI button never shows up", () => {
    load().install();
    (document.getElementById(config.buttonId) as HTMLButtonElement).click();
    vi.advanceTimersByTime(MAX_WAIT_MS + POLL_MS);
    expect(document.getElementById(config.buttonId)!.textContent).toBe(config.labels.missing);
  });

  it("does not click the MIDI button twice when the button is pressed twice", () => {
    addLibreScoreButtons("Download MIDI");
    const clicks = vi.fn();
    document.querySelector("button")!.addEventListener("click", clicks);
    load().install();
    const own = document.getElementById(config.buttonId) as HTMLButtonElement;
    own.click();
    own.click();
    vi.advanceTimersByTime(POLL_MS * 3);
    expect(clicks).toHaveBeenCalledTimes(1);
  });

  it("shows the result the app reports and lets the user try again", () => {
    const win = { document, location: { hostname: "musescore.com", pathname: SCORE_PATH, origin: "https://musescore.com" }, setTimeout, clearTimeout } as Record<string, unknown>;
    const factory = new Function(`return ${bridgeSource}`)() as (c: unknown, w: unknown) => Bridge;
    factory(config, win).install();
    const own = document.getElementById(config.buttonId) as HTMLButtonElement;
    (win.__humidiDownloadResult as (ok: boolean) => void)(true);
    expect(own.textContent).toBe(config.labels.done);
    (win.__humidiDownloadResult as (ok: boolean) => void)(false);
    expect(own.textContent).toBe(config.labels.failed);
    addLibreScoreButtons("Download MIDI");
    own.click();
    expect(own.textContent).toBe(config.labels.busy);
  });
});
