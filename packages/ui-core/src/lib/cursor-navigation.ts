"use client";

import { useCallback, useEffect, useRef } from "react";

type CursorHistory = {
  /** The query identity the history belongs to. */
  resetKey: string;
  /** The cursor that led to each visited cursor (`undefined`: first page). */
  previousByCursor: Map<string, string | undefined>;
};

/**
 * Keeps the opaque cursor that led to each visited page. A cursor opened
 * directly has no known predecessor, so Previous safely returns to page one.
 * History belongs to one `resetKey` (filters, range, sort, limit): a new key
 * discards it so a cursor is never reused against a different query.
 */
export function useCursorNavigation({
  cursor,
  onCursorChange,
  resetKey,
}: Readonly<{
  cursor?: string;
  onCursorChange: (cursor?: string) => void;
  resetKey: string;
}>) {
  const history = useRef<CursorHistory>({
    previousByCursor: new Map(),
    resetKey,
  });
  const navigationPending = useRef(false);

  useEffect(() => {
    navigationPending.current = false;
  }, [cursor, resetKey]);

  const currentHistory = useCallback(() => {
    if (history.current.resetKey !== resetKey) {
      history.current = { previousByCursor: new Map(), resetKey };
    }
    return history.current.previousByCursor;
  }, [resetKey]);

  const next = useCallback(
    (nextCursor: string | null | undefined) => {
      if (!nextCursor || navigationPending.current) return;
      currentHistory().set(nextCursor, cursor);
      navigationPending.current = true;
      onCursorChange(nextCursor);
    },
    [currentHistory, cursor, onCursorChange],
  );

  const previous = useCallback(() => {
    if (!cursor || navigationPending.current) return;
    const previousCursor = currentHistory().get(cursor);
    navigationPending.current = true;
    onCursorChange(previousCursor);
  }, [currentHistory, cursor, onCursorChange]);

  return {
    hasPreviousPage: Boolean(cursor),
    next,
    previous,
  } as const;
}
