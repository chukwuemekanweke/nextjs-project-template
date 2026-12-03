import { IconTile } from "@template/ui-core";
import type { ReactNode } from "react";

/**
 * Page heading for dashboard pages (reference `.page-head`): optional icon
 * tile and eyebrow, the page `h1`, a description, and right-aligned actions
 * that stack under the heading on phones. It sits directly on the page
 * background inside the shell's content area — the application top bar is
 * `DashboardTopbar`. `titleAdornment` sits inline right after the title
 * (for example a small status indicator) and wraps with it on phones.
 */
export function DashboardHeader({
  eyebrow,
  icon,
  title,
  titleAdornment,
  description,
  actions,
}: Readonly<{
  eyebrow?: string;
  icon?: ReactNode;
  title: string;
  /** Small inline element beside the title, inside the heading row. */
  titleAdornment?: ReactNode;
  description?: string;
  actions?: ReactNode;
}>) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-4 sm:items-center">
        {icon ? <IconTile size="lg">{icon}</IconTile> : null}
        <div className="min-w-0">
          {eyebrow ? (
            <p className="eyebrow text-brand-ink mb-1">{eyebrow}</p>
          ) : null}
          {titleAdornment ? (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="text-h1 text-fg min-w-0 break-words">{title}</h1>
              {titleAdornment}
            </div>
          ) : (
            <h1 className="text-h1 text-fg break-words">{title}</h1>
          )}
          {description ? (
            <p className="text-fg-muted mt-1.5 max-w-3xl">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex flex-wrap gap-3 max-sm:*:flex-auto">{actions}</div>
      ) : null}
    </div>
  );
}
