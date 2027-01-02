import type { PageId } from "../pages/pageIds";

export type PageTransition = "forward" | "back" | "swap" | "none";

const MAIN_PAGE: PageId = "home";

export function pageTransition(from: PageId, to: PageId): PageTransition {
  if (from === to) return "none";
  if (from === MAIN_PAGE) return "forward";
  if (to === MAIN_PAGE) return "back";
  return "swap";
}
