import { createPortal } from "react-dom";
import type { ReactNode } from "react";

interface LayerPortalProps {
  layer: HTMLElement | null | undefined;
  children: ReactNode;
}

export function LayerPortal({ layer, children }: LayerPortalProps) {
  return layer ? createPortal(children, layer) : <>{children}</>;
}
