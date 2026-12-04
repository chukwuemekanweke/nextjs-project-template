/**
 * JSON that must never be cached: setup keys, recovery codes and the
 * enrollment status belong to one administrator and one moment.
 */
export function noStoreJson(body: unknown): Response {
  return Response.json(body, {
    headers: { "Cache-Control": "no-store, private" },
  });
}
