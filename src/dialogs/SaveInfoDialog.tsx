import { useEffect, useState } from "react";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { buildSaveInfoSections, type InfoSection } from "../lib/saveInfo";
import { readSaveInfo } from "../lib/tauri";

const SAVE_INFO_WIDTH = 560;

interface SaveInfoDialogProps {
  filepath: string;
  saveName: string;
  hearted: boolean;
  pinned: boolean;
  onClose: () => void;
}

/** Everything a save stores, read-only: the save, the song, the playback settings and the humanization. */
export function SaveInfoDialog({ filepath, saveName, hearted, pinned, onClose }: SaveInfoDialogProps) {
  const [sections, setSections] = useState<InfoSection[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    readSaveInfo(filepath)
      .then((metadata) => {
        if (!cancelled) setSections(buildSaveInfoSections(metadata, { saveName, hearted, pinned }));
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [filepath, saveName, hearted, pinned]);

  return (
    <Modal title="SAVE INFO" onClose={onClose} width={SAVE_INFO_WIDTH} height="auto" footer={<Button onClick={onClose}>Close</Button>}>
      <div className="save-info">
        {error ? (
          <p role="alert" className="save-info__error">
            Could not read this save: {error}
          </p>
        ) : sections === null ? (
          <p className="save-info__loading">Loading...</p>
        ) : (
          sections.map((section) => (
            <section key={section.title} className="save-info__section">
              <h3 className="save-info__title">{section.title}</h3>
              {section.rows.map((row) => (
                <div key={row.label} className="folder-info__row">
                  <span className="folder-info__label">{row.label}</span>
                  <span className="folder-info__value">{row.value}</span>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
    </Modal>
  );
}
