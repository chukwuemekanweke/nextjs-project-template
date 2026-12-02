import type { ReactNode } from "react";

export type AdminTimelineItem = Readonly<{
  id: string;
  meta: ReactNode;
  title: ReactNode;
}>;

/**
 * Reference `.tl`: a brand dot with a soft ring per event, joined by a
 * connector line, a small semibold title and a faint caption beneath.
 */
export function AdminTimeline({
  items,
  label,
}: Readonly<{ items: readonly AdminTimelineItem[]; label: string }>) {
  return (
    <ol aria-label={label} className="grid">
      {items.map((item) => (
        <li
          className="before:bg-border relative flex gap-3.5 pb-[18px] before:absolute before:top-4 before:bottom-0 before:left-[5px] before:w-0.5 last:pb-0 last:before:hidden"
          key={item.id}
        >
          <span
            aria-hidden="true"
            className="bg-brand ring-brand-soft mt-[5px] size-3 shrink-0 rounded-full ring-4"
          />
          <div className="min-w-0">
            <p className="text-small text-fg font-semibold break-words">
              {item.title}
            </p>
            <p className="text-caption text-fg-subtle">{item.meta}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
