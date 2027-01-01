import type { ReactNode } from "react";
import { useScrollEnds } from "../lib/useScrollEnds";
import { Button } from "./Button";
import { ScrollCarets } from "./ScrollCarets";

interface TabPageProps {
  title?: string;
  tabs: readonly string[];
  active: number;
  onChange: (index: number) => void;
  lead?: ReactNode;
  overlay?: ReactNode;
  hideTabs?: boolean;
  children: ReactNode;
}

export function TabPage({ title, tabs, active, onChange, lead, overlay, hideTabs = false, children }: TabPageProps) {
  const strip = useScrollEnds(tabs.length);
  const overflowing = !(strip.atStart && strip.atEnd);
  return (
    <div className="tab-page">
      {!hideTabs && (
        <div className="tab-page__header">
          {title && <h1 className="tab-page__title">{title}</h1>}
          {lead}
          <div className="tab-page__tabs-wrap">
            {overflowing && <ScrollCarets strip={strip} leftLabel="Scroll tabs left" rightLabel="Scroll tabs right" />}
            <div className="tab-page__tabs" ref={strip.ref} onScroll={strip.onScroll}>
              {tabs.map((label, i) => (
                <Button key={label} variant="tab" active={active === i} data-label={label} onClick={() => onChange(i)}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="tab-page__body">
        <div className={`tab-page__page${overlay ? " tab-page__page--with-overlay" : ""}`}>{children}</div>
        {overlay}
      </div>
    </div>
  );
}
