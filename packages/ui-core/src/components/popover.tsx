"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

/**
 * Click-, tap- and keyboard-opened explanation on Radix Popover. Unlike
 * `Tooltip`, it does not depend on hover, so touch and keyboard users get
 * the same content: the trigger toggles it (Enter/Space), Escape and an
 * outside press dismiss it, and focus returns to the trigger. The content
 * is portalled so scroll containers never clip it.
 *
 * ```tsx
 * <Popover>
 *   <PopoverTrigger asChild><button aria-label="About this">…</button></PopoverTrigger>
 *   <PopoverContent>Explanation.</PopoverContent>
 * </Popover>
 * ```
 */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  align = "start",
  className,
  sideOffset = 8,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        align={align}
        className={cn(
          "border-border bg-surface text-small text-fg z-popover motion-safe:animate-overlay-in max-w-[min(320px,calc(100vw-16px))] rounded-lg border px-3.5 py-3 shadow-lg",
          className,
        )}
        collisionPadding={8}
        sideOffset={sideOffset}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
