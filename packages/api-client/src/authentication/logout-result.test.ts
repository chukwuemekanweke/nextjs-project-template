import { expect, it } from "vitest";
import { readSessionLogoutResult } from "./logout-result";
it.each(["confirmed", "already_inactive", "unconfirmed"])(
  "reads explicit %s results",
  async (backendRevocation) => {
    const result = { backendRevocation, localCleanup: "confirmed" };
    expect(await readSessionLogoutResult(Response.json(result))).toEqual(
      result,
    );
  },
);
it("treats legacy 204 as local cleanup alone", async () => {
  expect(
    await readSessionLogoutResult(new Response(null, { status: 204 })),
  ).toEqual({ localCleanup: "confirmed", backendRevocation: "unconfirmed" });
});
it.each([
  new Response(null, { status: 401 }),
  Response.json({ backendRevocation: "confirmed" }),
  new Response("malformed"),
])("rejects incomplete or unsuccessful results", async (response) => {
  expect(await readSessionLogoutResult(response)).toBeUndefined();
});
