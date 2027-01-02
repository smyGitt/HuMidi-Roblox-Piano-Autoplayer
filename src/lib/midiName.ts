const MIDI_EXTENSION = /\.midi?$/i;

export function stripMidiExtension(fileName: string): string {
  return fileName.replace(MIDI_EXTENSION, "");
}

export function displayMidiName(fileName: string, hideExtension: boolean): string {
  if (!hideExtension) return fileName;
  const stripped = stripMidiExtension(fileName);
  return stripped === "" ? fileName : stripped;
}
