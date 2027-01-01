import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabPage } from "./TabPage";

const TABS = ["Info", "Humanize", "Playback", "Settings"];

function renderTabs() {
  const onChange = vi.fn();
  const view = render(
    <TabPage tabs={TABS} active={0} onChange={onChange}>
      page
    </TabPage>,
  );
  const strip = view.container.querySelector(".tab-page__tabs") as HTMLElement;
  return { strip, onChange };
}

function stub(strip: HTMLElement, scrollLeft: number, clientWidth: number, scrollWidth: number) {
  Object.defineProperty(strip, "scrollLeft", { value: scrollLeft, writable: true, configurable: true });
  Object.defineProperty(strip, "clientWidth", { value: clientWidth, configurable: true });
  Object.defineProperty(strip, "scrollWidth", { value: scrollWidth, configurable: true });
  const scrollBy = vi.fn();
  strip.scrollBy = scrollBy;
  fireEvent.scroll(strip);
  return scrollBy;
}

describe("TabPage", () => {
  it("gives each tab its label as data-label so the bold width is reserved", () => {
    renderTabs();
    expect(TABS.map((label) => screen.getByRole("button", { name: label }).getAttribute("data-label"))).toEqual(TABS);
  });

  it("shows no scroll carets while the tabs fit", () => {
    renderTabs();
    expect(screen.queryByRole("button", { name: "Scroll tabs left" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Scroll tabs right" })).toBeNull();
  });

  it("shows both carets once the tabs overflow, the left one disabled at the start", () => {
    const { strip } = renderTabs();
    stub(strip, 0, 300, 600);
    expect((screen.getByRole("button", { name: "Scroll tabs left" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Scroll tabs right" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("disables the right caret at the end of the tabs", () => {
    const { strip } = renderTabs();
    stub(strip, 300, 300, 600);
    expect((screen.getByRole("button", { name: "Scroll tabs left" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Scroll tabs right" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("scrolls the tabs by one bar width when a caret is clicked", () => {
    const { strip } = renderTabs();
    const scrollBy = stub(strip, 100, 300, 600);
    fireEvent.click(screen.getByRole("button", { name: "Scroll tabs right" }));
    fireEvent.click(screen.getByRole("button", { name: "Scroll tabs left" }));
    expect(scrollBy).toHaveBeenNthCalledWith(1, { left: 300, behavior: "smooth" });
    expect(scrollBy).toHaveBeenNthCalledWith(2, { left: -300, behavior: "smooth" });
  });

  it("does not switch tabs when a caret is clicked", () => {
    const { strip, onChange } = renderTabs();
    stub(strip, 100, 300, 600);
    fireEvent.click(screen.getByRole("button", { name: "Scroll tabs right" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("has no carets when the tabs are hidden", () => {
    render(
      <TabPage tabs={TABS} active={0} onChange={() => {}} hideTabs>
        page
      </TabPage>,
    );
    expect(screen.queryByRole("button", { name: "Scroll tabs left" })).toBeNull();
  });
});
