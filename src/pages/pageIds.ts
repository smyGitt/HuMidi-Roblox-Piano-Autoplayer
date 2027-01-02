export const PAGE_IDS = ["playback", "visualizer", "live", "playlist", "translator", "settings", "debug", "license"] as const;

export type PageId = (typeof PAGE_IDS)[number];
