/** Fired on `window` when the parts (track selection) dialog is dismissed without confirming: Cancel, X, Escape or a click outside. */
export const TRACK_SELECTION_CANCELLED = "track-selection-cancelled";

export function announceTrackSelectionCancelled() {
  window.dispatchEvent(new Event(TRACK_SELECTION_CANCELLED));
}
