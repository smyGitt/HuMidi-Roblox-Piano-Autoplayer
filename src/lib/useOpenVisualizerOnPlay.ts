import { useEffect, useRef } from "react";

interface OpenVisualizerOnPlayOptions {
  running: boolean;
  enabled: boolean;
  panelOpen: boolean;
  canOpen: () => boolean;
  open: () => void;
}

export function useOpenVisualizerOnPlay({ running, enabled, panelOpen, canOpen, open }: OpenVisualizerOnPlayOptions) {
  const wasRunning = useRef(false);
  const latest = useRef({ enabled, panelOpen, canOpen, open });
  latest.current = { enabled, panelOpen, canOpen, open };

  useEffect(() => {
    const started = running && !wasRunning.current;
    wasRunning.current = running;
    if (!started) return;
    const current = latest.current;
    if (!current.enabled || current.panelOpen) return;
    if (!current.canOpen()) return;
    current.open();
  }, [running]);
}
