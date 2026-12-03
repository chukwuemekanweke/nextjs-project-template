"use client";

import {
  FlaskIcon,
  PlugZapIcon,
  Popover,
  PopoverContent,
  PopoverTrigger,
  cn,
} from "@template/ui-core";
import {
  integrationStatusCopy,
  type IntegrationStatus,
} from "./integration-status";

/**
 * Small amber icon beside a page title that marks pending API integration:
 * a flask for sample-only pages (`demo`), a plug for pages that mix live and
 * marked sample sections (`partial`), nothing for `live`. It is a button
 * with an accessible name; pressing, tapping or Enter/Space opens the
 * explanation (no hover dependency), Escape closes it.
 */
export function IntegrationStatusIndicator({
  className,
  status,
}: Readonly<{ className?: string; status: IntegrationStatus }>) {
  if (status === "live") {
    return null;
  }
  const copy = integrationStatusCopy[status];
  const Icon = status === "demo" ? FlaskIcon : PlugZapIcon;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label={copy.label}
          className={cn(
            "border-warning/40 bg-warning-bg text-warning hover:border-warning focus-visible:outline-focus inline-grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border focus-visible:outline-2 focus-visible:outline-offset-2",
            className,
          )}
          data-integration-status={status}
          type="button"
        >
          <Icon size="sm" />
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <p className="text-fg font-semibold">{copy.label}</p>
        <p className="text-fg-muted mt-1">{copy.explanation}</p>
      </PopoverContent>
    </Popover>
  );
}
