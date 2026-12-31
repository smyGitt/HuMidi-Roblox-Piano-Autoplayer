import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setUiLocked } from "../lib/interactionLock";
import { Modal } from "./Modal";

function modalElement(): HTMLElement {
  return document.querySelector(".modal") as HTMLElement;
}

describe("Modal height", () => {
  it("defaults to 400 pixels", () => {
    render(<Modal title="T" onClose={vi.fn()}>x</Modal>);
    expect(modalElement().style.height).toBe("400px");
  });

  it("takes a number of pixels", () => {
    render(<Modal title="T" height={320} onClose={vi.fn()}>x</Modal>);
    expect(modalElement().style.height).toBe("320px");
  });

  it("fits its content when asked for auto", () => {
    render(<Modal title="T" height="auto" onClose={vi.fn()}>x</Modal>);
    expect(modalElement().style.height).toBe("auto");
  });
});

describe("Modal and the interaction lock", () => {
  afterEach(() => setUiLocked(false));

  it("closes when the lock turns on", () => {
    const onClose = vi.fn();
    render(<Modal title="T" onClose={onClose}>x</Modal>);
    act(() => setUiLocked(true));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes right away when it opens during the lock", () => {
    const onClose = vi.fn();
    setUiLocked(true);
    render(<Modal title="T" onClose={onClose}>x</Modal>);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open when no song is playing", () => {
    const onClose = vi.fn();
    render(<Modal title="T" onClose={onClose}>x</Modal>);
    expect(onClose).not.toHaveBeenCalled();
  });
});
