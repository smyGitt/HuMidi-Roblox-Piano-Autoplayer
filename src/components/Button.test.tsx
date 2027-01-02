import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, Link, buttonClassName } from "./Button";

describe("buttonClassName", () => {
  it("has no glow class by default", () => {
    expect(buttonClassName({})).not.toContain("btn--glow");
  });

  it("adds the glow class for the glow preset next to the other classes", () => {
    const name = buttonClassName({ variant: "icon", subtle: true, size: "md", glow: true }, "extra");
    expect(name.split(" ")).toEqual(["btn", "btn--icon", "btn--md", "btn--subtle", "btn--glow", "extra"]);
  });

  it("adds the indent and tile presets after glow, in a fixed order", () => {
    const name = buttonClassName({ variant: "item", glow: true, indent: true, tile: true }, "extra");
    expect(name.split(" ")).toEqual(["btn", "btn--item", "btn--glow", "btn--indent", "btn--tile", "extra"]);
  });

  it("has neither indent nor tile by default or when they are false", () => {
    expect(buttonClassName({})).not.toContain("btn--indent");
    expect(buttonClassName({})).not.toContain("btn--tile");
    expect(buttonClassName({ indent: false, tile: false })).toBe("btn btn--default");
  });

  it("keeps glow false when it is passed as false", () => {
    expect(buttonClassName({ glow: false })).not.toContain("btn--glow");
  });
});

describe("Button and Link", () => {
  it("Button passes glow through to its class and keeps it off the DOM attributes", () => {
    render(<Button glow>Go</Button>);
    const button = screen.getByText("Go");
    expect(button.className).toContain("btn--glow");
    expect(button.hasAttribute("glow")).toBe(false);
  });

  it("Button without glow has no glow class", () => {
    render(<Button>Go</Button>);
    expect(screen.getByText("Go").className).not.toContain("btn--glow");
  });

  it("Link passes glow through to its class", () => {
    render(
      <Link glow href="#x">
        Go
      </Link>,
    );
    const link = screen.getByText("Go");
    expect(link.className).toContain("btn--glow");
    expect(link.hasAttribute("glow")).toBe(false);
  });
});

describe("Button presets reach the DOM as classes only", () => {
  it("Button turns indent and tile into classes and never into attributes", () => {
    render(
      <Button indent tile>
        Go
      </Button>,
    );
    const button = screen.getByText("Go");
    expect(button.className).toContain("btn--indent");
    expect(button.className).toContain("btn--tile");
    expect(button.hasAttribute("indent")).toBe(false);
    expect(button.hasAttribute("tile")).toBe(false);
  });

  it("Link turns indent and tile into classes and never into attributes", () => {
    render(
      <Link indent tile href="#x">
        Go
      </Link>,
    );
    const link = screen.getByText("Go");
    expect(link.className).toContain("btn--indent");
    expect(link.className).toContain("btn--tile");
    expect(link.hasAttribute("indent")).toBe(false);
  });
});
