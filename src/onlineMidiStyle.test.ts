import { describe, expect, it } from "vitest";

const css: string = Object.values(
  import.meta.glob<string>("/src/styles/online-midi.css", { query: "?raw", import: "default", eager: true }),
)[0];

describe("online MIDI styles", () => {
  it("styles the dialog and the song credit", () => {
    ["\n.online-midi {", "\n.online-midi__hint {", "\n.online-midi__error {", "\n.online-midi__added-row {", "\n.song-credit {", "\n.song-credit__link {"].forEach(
      (selector) => expect(css).toContain(selector),
    );
  });

  it("uses only design tokens, never a raw px, ms or z-index number", () => {
    expect(css).not.toMatch(/\d+(px|ms|em|pt)\b/);
    expect(css).not.toMatch(/z-index:\s*\d/);
  });

  it("mutes the song page credit text while the author and the link stay readable", () => {
    const credit = css.split("\n.song-credit {")[1];
    expect(credit.split("}")[0]).toContain("color: var(--text_muted)");
    expect(credit).toMatch(/\.song-credit__author \{\s*color: var\(--text_primary\)/);
    expect(credit).toMatch(/\.song-credit__link \{\s*color: var\(--accent\)/);
  });

  it("never uses a raw colour", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
  });
  it("keeps every line of the dialog in the primary text colour", () => {
    const dialog = css.split("\n.song-credit {")[0];
    expect(dialog).not.toMatch(/text_muted|opacity|text_secondary/);
    expect(css).toMatch(/\.online-midi__hint \{[^}]*color: var\(--text_primary\)/);
  });
});
