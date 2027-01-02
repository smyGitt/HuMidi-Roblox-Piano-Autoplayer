type Listener = (message: string) => void;

const listeners = new Set<Listener>();

export function toast(message: string) {
  listeners.forEach((listener) => listener(message));
}

export function onToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function songProblemMessage(name: string, problem: string): string {
  return problem === "missing" ? `"${name}" is missing: the file was moved or deleted.` : `"${name}" is corrupt or not a MIDI file.`;
}
