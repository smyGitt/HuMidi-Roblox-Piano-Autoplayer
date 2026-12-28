/**
 * Lets the page on screen take files dropped on the window. The handler returns
 * false when it has nowhere to put them, so they are loaded as usual instead.
 */
export type DropHandler = (files: string[]) => boolean;

let current: DropHandler | null = null;

export function setDropTarget(handler: DropHandler): () => void {
  current = handler;
  return () => {
    if (current === handler) current = null;
  };
}

export const dropOnPage = (files: string[]): boolean => current?.(files) ?? false;
