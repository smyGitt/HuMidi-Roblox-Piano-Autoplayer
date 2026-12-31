export const PAGE_IDS = ["home", "playback", "visualizer", "translator", "settings", "debug", "license"] as const;

export type PageId = (typeof PAGE_IDS)[number];
