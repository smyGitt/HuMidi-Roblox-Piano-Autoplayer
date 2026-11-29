import { useLayoutEffect, useRef, useState } from "react";
import { useSongImage } from "../state/SongImageContext";

function bandHeight(host: HTMLElement): number {
  const lowest = host.querySelector(".tab-page__header") ?? host.querySelector(".file-header");
  if (!lowest) return 0;
  return Math.max(0, lowest.getBoundingClientRect().bottom - host.getBoundingClientRect().top);
}

export function HeaderGlass() {
  const { image } = useSongImage();
  const bandRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const host = bandRef.current?.parentElement;
    if (!image || !host) return;
    const measure = () => setHeight(bandHeight(host));
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(host);
    const mutation = new MutationObserver(measure);
    mutation.observe(host, { childList: true, subtree: true });
    return () => {
      resize?.disconnect();
      mutation.disconnect();
    };
  }, [image]);

  if (!image) return null;
  return (
    <div ref={bandRef} className="header-glass" style={{ height }} aria-hidden="true">
      <div className="header-glass__cover" style={{ backgroundImage: `url("${image}")` }} />
      <div className="header-glass__glass" />
    </div>
  );
}
