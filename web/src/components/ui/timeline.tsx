"use client";

// Timeline — Aceternity UI (via 21st.dev), MIT.
// LifeLoop changes: removed the demo heading, brand tokens instead of the
// neutral/purple palette, optional eyebrow + highlight per entry, and the beam
// re-measures when photos load or the viewport changes (upstream measured once).
// Restyled for the Swiss/technical direction (mono eyebrows, sans titles); the
// scroll-linked beam was removed so the line is static. Below 1024px (phones, tablets,
// print) the dots sit beside their entries (not sticky) and the gutter is narrower. Each title is one
// real <h3> (visible on phones, screen-reader-only on desktop); the desktop copy in
// the sticky column is visual only, so search engines don't see every title twice.

import React, { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export interface TimelineEntry {
  title: string;
  eyebrow?: string;
  highlight?: boolean;
  content: React.ReactNode;
}

export const Timeline = ({ data }: { data: TimelineEntry[] }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setHeight(el.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="w-full">
      <div ref={ref} className="relative mx-auto max-w-6xl pb-6">
        {data.map((item, index) => (
          <div key={index} className="flex justify-start pt-10 lg:gap-10 lg:pt-24">
            <div className="relative z-10 flex max-w-xs flex-col items-center self-start lg:sticky lg:top-28 lg:w-full lg:max-w-sm lg:flex-row">
              <div className="absolute left-0 flex h-5 w-8 items-center justify-center bg-surface lg:left-3 lg:h-10 lg:w-10 lg:rounded-full">
                <div
                  className={cn(
                    "h-4 w-4 rounded-full border-2",
                    item.highlight ? "border-yolk bg-yolk" : "border-primary bg-surface"
                  )}
                />
              </div>
              <div aria-hidden="true" className="hidden lg:block lg:pl-20">
                {item.eyebrow && <p className={cn("eyebrow", item.highlight ? "text-gold" : "text-muted-foreground")}>{item.eyebrow}</p>}
                <p className="mt-2 text-2xl leading-[1.05] font-semibold tracking-[-0.025em] text-balance lg:text-[1.7rem]">
                  {item.title}
                </p>
              </div>
            </div>

            <div className="relative w-full pr-1 pl-12 lg:pl-4">
              <div className="mb-3 lg:sr-only">
                {item.eyebrow && <p className={cn("eyebrow", item.highlight ? "text-gold" : "text-muted-foreground")}>{item.eyebrow}</p>}
                <h3 className="mt-2 text-2xl">{item.title}</h3>
              </div>
              {item.content}
            </div>
          </div>
        ))}
        <div
          style={{ height: height + "px" }}
          className="absolute top-0 left-[15px] w-[2px] overflow-hidden lg:left-8 bg-linear-to-b from-transparent from-[0%] via-primary/35 to-transparent to-[99%] [mask-image:linear-gradient(to_bottom,transparent_0%,black_10%,black_90%,transparent_100%)]"
        >

        </div>
      </div>
    </div>
  );
};
