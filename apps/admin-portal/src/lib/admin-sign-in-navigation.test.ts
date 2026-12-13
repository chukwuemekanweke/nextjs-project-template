import { describe, expect, it, vi } from "vitest";
import { replaceAfterAdminSignIn } from "./admin-sign-in-navigation";

describe("replaceAfterAdminSignIn", () => {
  it("opens the validated destination as a fresh document and replaces history", () => {
    const replace = vi.fn();
    replaceAfterAdminSignIn("/", replace);
    expect(replace).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith("/");
  });
});
