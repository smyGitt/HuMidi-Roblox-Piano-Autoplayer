import { usePlaybackEngine } from "../state/PlaybackEngineContext";
import { pickMidiFile } from "./pickMidiFile";
import { isTauri } from "./tauri";

export function useOpenMidiFile(): () => void {
  const engine = usePlaybackEngine();
  return () => {
    if (isTauri()) {
      void engine.openFileBrowser();
      return;
    }
    pickMidiFile((name) => void engine.loadFile(name, name));
  };
}
