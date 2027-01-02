import { usePersistedIdList } from "./usePersistedIdList";

export const HEARTED_SAVES_KEY = "ui_hearted_saves";
export const PINNED_SAVES_KEY = "ui_pinned_saves";

/** Which saves are favourited and which are pinned to the top. A save's id is its file path. */
export function useSaveMarks() {
  const hearted = usePersistedIdList(HEARTED_SAVES_KEY);
  const pinned = usePersistedIdList(PINNED_SAVES_KEY);
  return {
    isHearted: hearted.has,
    toggleHeart: hearted.toggle,
    isPinned: pinned.has,
    togglePin: pinned.toggle,
  };
}
