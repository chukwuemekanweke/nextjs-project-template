import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import * as tar from "tar";
const npm = (args, cwd) =>
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
const [pkg] = JSON.parse(npm(["pack", "--json", "--ignore-scripts"]));
const packageManifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
assert.deepEqual(packageManifest.repository, {
  type: "git",
  url: "git+https://github.com/chukwuemekanweke/nextjs-project-template.git",
  directory: "tooling/create-chidelu-frontend",
});
assert.equal(packageManifest.publishConfig.access, "public");
assert.equal(packageManifest.license, "MIT");
assert.deepEqual(fs.readFileSync("LICENSE"), fs.readFileSync("../../LICENSE"));
const templateManifest = JSON.parse(
  fs.readFileSync("templates/manifest.json", "utf8"),
);
const stableRelease = templateManifest.releases.find(
  ({ version }) => version === templateManifest.stable,
);
assert.ok(stableRelease, "Stable template release is missing");
const sources = JSON.parse(fs.readFileSync("release-sources.json", "utf8"));
assert.equal(stableRelease.commit, sources[stableRelease.version]);
const templateArchive = `templates/${stableRelease.version}.tar`;
assert.equal(
  createHash("sha256").update(fs.readFileSync(templateArchive)).digest("hex"),
  stableRelease.sha256,
);
const archivePaths = [];
await tar.t({
  file: templateArchive,
  strict: true,
  onEntry(entry) {
    archivePaths.push(entry.path.replace(/\/$/, ""));
  },
});
for (const required of [
  "apps/user-portal/package.json",
  "apps/admin-portal/package.json",
  "apps/public-portal/package.json",
  "packages/ui-core/LICENSE.tailadmin",
  "packages/dashboard-ui/LICENSE.tailadmin",
  "packages/public-ui/LICENSE.solid",
  "apps/public-portal/LICENSE.solid",
  "pnpm-lock.yaml",
])
  assert.ok(archivePaths.includes(required), `Template is missing ${required}`);
for (const entry of archivePaths)
  assert.doesNotMatch(
    entry,
    /(^|\/)(\.git|node_modules|\.next|\.turbo|coverage|qa-captures|create-chidelu-frontend)(\/|$)|(^|\/)\.env(?!\.example$)|\.(pem|key|pfx|p12)$/i,
    `Template contains excluded path ${entry}`,
  );
const packedFiles = new Set(pkg.files.map(({ path }) => path));
assert.ok(
  pkg.files.every(({ path }) =>
    /^(dist\/cli.js|templates\/([\d.]+tar|manifest.json)|LICENSE|README.md|package.json)$/.test(
      path,
    ),
  ),
);
for (const required of [
  "dist/cli.js",
  "LICENSE",
  `templates/${stableRelease.version}.tar`,
  "templates/manifest.json",
  "README.md",
  "package.json",
])
  assert.ok(packedFiles.has(required), `Packed package is missing ${required}`);
npm(["publish", pkg.filename, "--dry-run", "--ignore-scripts"]);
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
  const generated = path.join(dir, "demo");
  assert.deepEqual(
    fs.readFileSync(path.join(generated, "LICENSE")),
    fs.readFileSync("LICENSE"),
  );
  for (const required of [
    "apps/user-portal/package.json",
    "apps/admin-portal/package.json",
    "apps/public-portal/package.json",
    "packages/api-client/package.json",
    "packages/ui-core/LICENSE.tailadmin",
    "packages/dashboard-ui/LICENSE.tailadmin",
    "packages/public-ui/LICENSE.solid",
    "apps/public-portal/LICENSE.solid",
    "pnpm-lock.yaml",
    "template-release.json",
  ])
    assert.ok(
      fs.existsSync(path.join(generated, required)),
      `Generated project is missing ${required}`,
    );
  for (const excluded of [
    ".git",
    "node_modules",
    ".next",
    ".turbo",
    "coverage",
    "tooling/create-chidelu-frontend",
  ])
    assert.equal(
      fs.existsSync(path.join(generated, excluded)),
      false,
      `Generated project contains ${excluded}`,
    );
  const release = JSON.parse(
    fs.readFileSync(path.join(generated, "template-release.json"), "utf8"),
  );
  assert.deepEqual(release, stableRelease);
  assert.match(release.commit, /^[0-9a-f]{40}$/);
  assert.match(release.sha256, /^[0-9a-f]{64}$/);
  const workflow = fs.readFileSync(
    path.join(generated, ".github/workflows/frontend-ci.yml"),
    "utf8",
  );
  assert.match(workflow, /IMAGE_PUBLISH_ENABLED/);
  assert.doesNotMatch(workflow, /^  notify-deployment-failure:/m);
  assert.doesNotMatch(workflow, /docker\.io\/chukwuemekanweke\//);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
