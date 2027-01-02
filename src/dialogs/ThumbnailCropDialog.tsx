import { useState } from "react";
import Cropper from "react-easy-crop";
import { Modal } from "../components/Modal";
import { Button } from "../components/Button";
import { Label } from "../components/Label";
import { RangeInput } from "../components/Field";
import { cropToPngDataUrl, type CropArea } from "../lib/cropImage";

const CROP_DIALOG_WIDTH = 520;
const SQUARE_ASPECT = 1;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.01;

interface ThumbnailCropDialogProps {
  source: string;
  onConfirm: (dataUrl: string) => void;
  onCancel: () => void;
}

export function ThumbnailCropDialog({ source, onConfirm, onCancel }: ThumbnailCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [area, setArea] = useState<CropArea | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!area) return;
    try {
      onConfirm(await cropToPngDataUrl(source, area));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal
      title="Choose thumbnail area"
      onClose={onCancel}
      hideClose
      width={CROP_DIALOG_WIDTH}
      height="auto"
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="accent" disabled={!area} onClick={() => void confirm()}>
            Use picture
          </Button>
        </>
      }
    >
      <div className="crop">
        <div className="crop__stage">
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            aspect={SQUARE_ASPECT}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />
        </div>
        <div className="crop__zoom">
          <Label>Zoom</Label>
          <RangeInput
            aria-label="Zoom"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={ZOOM_STEP}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </div>
        {error && <span className="save-dialog__error">{error}</span>}
      </div>
    </Modal>
  );
}
