import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as tar from "tar";

const version = process.argv[2] ?? "1.0.0";
if (!/^\d+\.\d+\.\d+$/.test(version))
  throw Error("Expected a stable template version");
const git = (...args) =>
  execFileSync("git", ["-C", "../..", ...args], { encoding: "utf8" }).trim();
const commit = git("rev-parse", "HEAD");
const releaseSource = JSON.parse(
  fs.readFileSync("release-sources.json", "utf8"),
);
if (process.env.CI && !Object.hasOwn(releaseSource, version))
  throw Error("CI requires a pinned template source");
if (releaseSource[version] !== commit && !process.env.CI) {
  console.warn("Local preview. Release builds use the pinned source commit.");
}
const output = path.resolve("templates");
fs.mkdirSync(output, { recursive: true });
const archive = path.join(output, version + ".tar");
if (fs.existsSync(archive)) throw Error("Template version already prepared");
const stage = fs.mkdtempSync(path.join(tmpdir(), "template-"));
const read = (file) => fs.readFileSync(path.join(stage, file), "utf8");
const write = (file, data) => fs.writeFileSync(path.join(stage, file), data);
try {
  const input = path.join(stage, "source.tar");
  git(
    "archive",
    "--format=tar",
    "--output=" + input,
    releaseSource[version] ?? commit,
    "apps",
    "packages",
    "tooling/ui-workbench",
    "docs",
    "deploy",
    ".github/docker-images.json",
    ".github/vps-deploy.production.json",
    ".github/vps-deploy.development.json",
    ".github/workflows/frontend-ci.yml",
    ".github/pull_request_template.md",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "turbo.json",
    "prettier.config.mjs",
    ".prettierignore",
    ".npmrc",
    ".node-version",
    ".nvmrc",
    ".gitignore",
    ".dockerignore",
    "backendprojecttemplatewebapi.json",
  );
  await tar.x({
    file: input,
    cwd: stage,
    strict: true,
    filter: (file) =>
      !/(^|\/)(\.env(?!\.example$)|node_modules|\.next|\.turbo|coverage|qa-captures|\.git\/)/i.test(
        file,
      ),
  });
  fs.unlinkSync(input);
  fs.copyFileSync("LICENSE", path.join(stage, "LICENSE"));
  const workflow = ".github/workflows/frontend-ci.yml";
  write(
    workflow,
    read(workflow)
      .replaceAll("\r\n", "\n")
      .replace(
        "github.ref == 'refs/heads/main'",
        "github.ref == 'refs/heads/main' && vars.IMAGE_PUBLISH_ENABLED == 'true'",
      )
      .replace(/  [\w-]*notif[\w-]*:\n[\s\S]*$/, "")
      .replaceAll("frontendprojecttemplate", "exampleproject"),
  );
  for (const file of [
    ".github/docker-images.json",
    ".github/vps-deploy.production.json",
    ".github/vps-deploy.development.json",
    "deploy/vps-deploy-stack.production.json",
    "deploy/vps-deploy-stack.development.json",
  ]) {
    const config = JSON.parse(read(file));
    const image = (value) =>
      value
        .replace(/^docker.io\/[^/]+\//, "docker.io/replace-me/")
        .replace("frontendprojecttemplate", "exampleproject");
    if (config.images)
      for (const entry of config.images) entry.image = image(entry.image);
    if (config.allowedSourceRepositories) {
      config.allowedSourceRepositories = ["replace-me/exampleproject"];
      config.allowedImageRepositories =
        config.allowedImageRepositories.map(image);
      config.stackName = config.stackName.replace(
        "frontendprojecttemplate",
        "exampleproject",
      );
      config.deploymentPath = "/srv/exampleproject/" + config.environment;
    }
    if (config.remoteDeploymentPath)
      config.remoteDeploymentPath =
        "/srv/exampleproject/" + config.remoteDeploymentPath.split("/").pop();
    write(file, JSON.stringify(config, null, 2) + "\n");
  }
  for (const file of [
    "deploy/stack.env.example",
    "deploy/stack.development.env.example",
  ])
    write(
      file,
      read(file)
        .replaceAll("frontendprojecttemplate", "exampleproject")
        .replace(/^API_BASE_URL=.*$/m, "API_BASE_URL=https://api.example.com"),
    );
  write(
    "docs/architecture/05-development-and-extension-guide.md",
    read("docs/architecture/05-development-and-extension-guide.md").split(
      "## Git and pull-request workflow",
    )[0] +
      "## Git and pull-request workflow\n\nUse your own Git remote and open a pull request against main.\n",
  );
  write(
    "docs/architecture/10-ci-cd-and-deployment.md",
    read("docs/architecture/10-ci-cd-and-deployment.md")
      .replaceAll("frontendprojecttemplate", "exampleproject")
      .replaceAll("docker.io/chukwuemekanweke/", "docker.io/replace-me/")
      .replaceAll(
        "chukwuemekanweke/nextjs-project-template",
        "replace-me/exampleproject",
      )
      .replaceAll("chidelu.com", "example.com")
      .replace(
        /^# .*$/m,
        "# Deployment\n\nConfigure your registry, source repository, host paths and environment first. Set IMAGE_PUBLISH_ENABLED=true to publish on main. Deployment also requires the target enable variable. Notifications are disabled.",
      ),
  );
  const root = JSON.parse(read("package.json"));
  execFileSync(
    process.execPath,
    [
      path.resolve("node_modules/prettier/bin/prettier.cjs"),
      "--no-config",
      "--write",
      ".github/*.json",
      "deploy/*.json",
      "docs/architecture/05-development-and-extension-guide.md",
      "docs/architecture/10-ci-cd-and-deployment.md",
    ],
    { cwd: stage },
  );
  const files = fs.readdirSync(stage).sort();
  await tar.c(
    { cwd: stage, file: archive, portable: true, noMtime: true, strict: true },
    files,
  );
  const manifest = path.join(output, "manifest.json");
  const releases = fs.existsSync(manifest)
    ? JSON.parse(fs.readFileSync(manifest, "utf8")).releases
    : [];
  releases.push({
    version,
    commit: releaseSource[version] ?? commit,
    node: root.engines.node,
    pnpm: root.packageManager.split("@")[1],
    sha256: createHash("sha256").update(fs.readFileSync(archive)).digest("hex"),
  });
  fs.writeFileSync(
    manifest,
    JSON.stringify({ stable: version, releases }, null, 2) + "\n",
  );
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
