import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThumbnailCropDialog } from "./ThumbnailCropDialog";

const cropMocks = vi.hoisted(() => ({
  cropToPngDataUrl: vi.fn<(source: string, area: unknown) => Promise<string>>(() =>
    Promise.resolve("data:image/png;base64,CROPPED"),
  ),
}));
vi.mock("../lib/cropImage", () => cropMocks);

const AREA = { x: 10, y: 20, width: 100, height: 100 };

const cropperProps = vi.hoisted(() => ({ latest: null as null | Record<string, unknown> }));
vi.mock("react-easy-crop", () => ({
  default: (props: Record<string, unknown>) => {
    cropperProps.latest = props;
    return (
      <div data-testid="cropper">
        <button onClick={() => (props.onCropComplete as (a: unknown, b: unknown) => void)({}, AREA)}>complete</button>
        <button onClick={() => (props.onZoomChange as (z: number) => void)(2)}>zoom</button>
      </div>
    );
  },
}));

const SOURCE = "data:image/png;base64,SOURCE";

function open() {
  const props = { source: SOURCE, onConfirm: vi.fn(), onCancel: vi.fn() };
  render(<ThumbnailCropDialog {...props} />);
  return props;
}

beforeEach(() => {
  cropMocks.cropToPngDataUrl.mockReset().mockResolvedValue("data:image/png;base64,CROPPED");
  cropperProps.latest = null;
});

describe("ThumbnailCropDialog", () => {
  it("crops the given picture with a fixed square aspect", () => {
    open();
    expect(cropperProps.latest?.image).toBe(SOURCE);
    expect(cropperProps.latest?.aspect).toBe(1);
  });

  it("cannot be confirmed before the crop area is known", () => {
    open();
    expect((screen.getByRole("button", { name: "Use picture" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("starts unzoomed and zoom changes from the cropper and the slider are applied", () => {
    open();
    expect(cropperProps.latest?.zoom).toBe(1);
    fireEvent.click(screen.getByText("zoom"));
    expect(cropperProps.latest?.zoom).toBe(2);
    fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "3" } });
    expect(cropperProps.latest?.zoom).toBe(3);
  });

  it("confirms with the png cropped to the chosen area", async () => {
    const { onConfirm } = open();
    fireEvent.click(screen.getByText("complete"));
    fireEvent.click(screen.getByRole("button", { name: "Use picture" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("data:image/png;base64,CROPPED"));
    expect(cropMocks.cropToPngDataUrl).toHaveBeenCalledWith(SOURCE, AREA);
  });

  it("cancels without cropping", () => {
    const { onCancel, onConfirm } = open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(cropMocks.cropToPngDataUrl).not.toHaveBeenCalled();
  });

  it("shows the error and stays open when the crop fails", async () => {
    cropMocks.cropToPngDataUrl.mockRejectedValueOnce(new Error("Could not crop that picture."));
    const { onConfirm, onCancel } = open();
    fireEvent.click(screen.getByText("complete"));
    fireEvent.click(screen.getByRole("button", { name: "Use picture" }));
    expect(await screen.findByText("Could not crop that picture.")).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
