import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const npm = (args, cwd) =>
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
const [pkg] = JSON.parse(npm(["pack", "--json", "--ignore-scripts"]));
assert.ok(
  pkg.files.every(({ path }) =>
    /^(dist\/cli.js|templates\/([\d.]+tar|manifest.json)|README.md|package.json)$/.test(
      path,
    ),
  ),
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "packed-"));
try {
  fs.copyFileSync(pkg.filename, path.join(dir, "cli.tgz"));
  npm(
    ["install", "--ignore-scripts", "--no-audit", "--no-fund", "./cli.tgz"],
    dir,
  );
  npm(
    [
      "exec",
      "--offline",
      "--",
      "create-chidelu-frontend",
      "demo",
      "--yes",
      "--skip-install",
      "--skip-git",
    ],
    dir,
  );
  assert.ok(fs.existsSync(path.join(dir, "demo", "pnpm-lock.yaml")));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
