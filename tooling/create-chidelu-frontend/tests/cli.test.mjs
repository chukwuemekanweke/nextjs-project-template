import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { extract, validatePath } from "../dist/cli.js";
import { createHash } from "node:crypto";
import * as tar from "tar";
const cli = path.resolve("dist/cli.js");
const run = (...args) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "create-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("rejects ambiguous and unsafe names", () => {
  for (const name of [
    "../a",
    "/x",
    "a/../b",
    "C:/a",
    "a\\b",
    "NUL.txt",
    "x.",
    "x ",
    "a:b",
    "//host",
    "COM1",
  ])
    assert.throws(() => validatePath(name));
});
test("rejects checksum mismatch and links before extraction", async (t) => {
  const dir = scratch(t);
  const file = path.join(dir, "test.tar");
  fs.writeFileSync(path.join(dir, "a"), "hello");
  fs.linkSync(path.join(dir, "a"), path.join(dir, "b"));
  await tar.c({ file, cwd: dir }, ["a", "b"]);
  await assert.rejects(extract(file, "bad", dir), /checksum/);
  await assert.rejects(
    extract(
      file,
      createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      dir,
    ),
    /Unsafe/,
  );
});
test("rejects duplicate entries and malformed archives", async (t) => {
  const dir = scratch(t);
  const file = path.join(dir, "bad.tar");
  fs.writeFileSync(path.join(dir, "a"), "a");
  await tar.c({ file, cwd: dir }, ["a", "a"]);
  const check = () =>
    extract(
      file,
      createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      dir,
    );
  await assert.rejects(check(), /Unsafe/);
  fs.writeFileSync(file, "invalid");
  await assert.rejects(check(), /Invalid/);
});
test("rejects unavailable versions and preserves existing files", (t) => {
  const dir = scratch(t);
  fs.writeFileSync(path.join(dir, "keep"), "keep");
  assert.equal(run(dir, "--yes").status, 1);
  assert.equal(fs.readFileSync(path.join(dir, "keep"), "utf8"), "keep");
  for (const version of ["latest", "0.0.0", "../bad"])
    assert.equal(
      run(path.join(dir, "new"), "--template-version", version, "--yes").status,
      1,
    );
  assert.equal(run(path.join(dir, "NUL"), "--yes").status, 1);
  const unavailable = run(
    path.join(dir, "new"),
    "--template-version",
    "0.0.0",
    "--yes",
  );
  assert.match(unavailable.stderr, /Available versions: 1\.0\.0/);
});
test("generates a private workspace with gated publishing", (t) => {
  const dir = path.join(scratch(t), "Mon Démo");
  const result = run(
    dir,
    "--yes",
    "--skip-install",
    "--skip-git",
    "--template-version",
    JSON.parse(fs.readFileSync("templates/manifest.json")).stable,
    "--product-name",
    "A & B #1",
    "--organization-name",
    "Café",
  );
  assert.equal(result.status, 0, result.stderr);
  const read = (file) => fs.readFileSync(path.join(dir, file), "utf8");
  assert.equal(
    JSON.parse(read("template-release.json")).version,
    JSON.parse(fs.readFileSync("templates/manifest.json")).stable,
  );
  for (const portal of ["user", "admin", "public"]) {
    assert.match(
      read("apps/" + portal + "-portal/.env.production"),
      /A & B #1/,
    );
    assert.doesNotMatch(
      read("apps/" + portal + "-portal/.env.production"),
      /localhost|chidelu.com/,
    );
  }
  assert.match(
    read(".github/workflows/frontend-ci.yml"),
    /IMAGE_PUBLISH_ENABLED/,
  );
  assert.doesNotMatch(
    read(".github/workflows/frontend-ci.yml"),
    /notify-deployment-failure/,
  );
  assert.doesNotMatch(read(".github/docker-images.json"), /chukwuemekanweke/);
  assert.equal(fs.existsSync(path.join(dir, ".git")), false);
  assert.equal(
    fs.existsSync(path.join(dir, "tooling/create-chidelu-frontend")),
    false,
  );
});
