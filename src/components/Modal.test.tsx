import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
