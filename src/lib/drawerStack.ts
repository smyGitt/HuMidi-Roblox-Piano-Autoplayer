export type DrawerId = "parts" | "playback" | "pedal" | "humanize";

export type DrawerStack = readonly DrawerId[];

const NOT_OPEN = -1;

export function toggleDrawer(stack: DrawerStack, id: DrawerId): DrawerStack {
  return stack.includes(id) ? stack.filter((open) => open !== id) : [...stack, id];
}

export function raiseDrawer(stack: DrawerStack, id: DrawerId): DrawerStack {
  if (!stack.includes(id)) return stack;
  return [...stack.filter((open) => open !== id), id];
}

export function closeTopDrawer(stack: DrawerStack): DrawerStack {
  return stack.slice(0, -1);
}

export function drawerDepth(stack: DrawerStack, id: DrawerId): number {
  const index = stack.indexOf(id);
  return index === NOT_OPEN ? NOT_OPEN : stack.length - 1 - index;
}
