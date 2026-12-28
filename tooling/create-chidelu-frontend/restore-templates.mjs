import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as tar from "tar";

const previous = "create-chidelu-frontend@0.1.0";
const expected =
  "7d4ea2110fb9254031cb1c515455b1e4823dfc6a602b261e6c3ad7e875371be1";
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "frontend-release-"));
try {
  const windows = process.platform === "win32";
  const [pkg] = JSON.parse(
    execFileSync(
      windows ? "npm.cmd" : "npm",
      [
        "pack",
        previous,
        "--json",
        "--ignore-scripts",
        "--registry=https://registry.npmjs.org",
      ],
      { cwd: stage, encoding: "utf8", shell: windows },
    ),
  );
  const input = fs.readFileSync(path.join(stage, pkg.filename));
  assert.equal(createHash("sha256").update(input).digest("hex"), expected);
  await tar.x({ input, cwd: stage, strict: true }, ["package/templates"]);
  fs.cpSync(path.join(stage, "package/templates"), "templates", {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
