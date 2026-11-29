import { describe, expect, it } from "vitest";
import { fileNameFromPath } from "./fileNameFromPath";

describe("fileNameFromPath", () => {
  it("returns the last segment of a Windows path", () => {
    expect(fileNameFromPath("C:\\midi\\Etude.mid")).toBe("Etude.mid");
  });

  it("returns the last segment of a POSIX path", () => {
    expect(fileNameFromPath("/home/me/Etude.mid")).toBe("Etude.mid");
  });

  it("returns a bare name unchanged", () => {
    expect(fileNameFromPath("Etude.mid")).toBe("Etude.mid");
  });

  it("falls back to the whole path when it ends with a separator", () => {
    expect(fileNameFromPath("C:\\midi\\")).toBe("C:\\midi\\");
  });
});
