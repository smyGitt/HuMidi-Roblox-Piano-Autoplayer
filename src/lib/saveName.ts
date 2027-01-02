import { stripMidiExtension } from "./midiName";

export function defaultSaveName(fileName: string): string {
  return stripMidiExtension(fileName);
}
