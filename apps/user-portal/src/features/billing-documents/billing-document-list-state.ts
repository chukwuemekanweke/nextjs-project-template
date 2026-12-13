export function billingDocumentListHref(
  pathname: string,
  params: URLSearchParams,
  nextCursor?: string,
  changes: Record<string, string | undefined> = {},
): string {
  const next = new URLSearchParams(params);
  next.delete("cursor");
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value);
    else next.delete(name);
  }
  if (nextCursor) next.set("cursor", nextCursor);
  const query = next.toString();
  return `${pathname}${query ? `?${query}` : ""}`;
}
