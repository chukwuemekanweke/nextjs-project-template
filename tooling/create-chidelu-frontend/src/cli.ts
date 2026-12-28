#!/usr/bin/env node
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import * as tar from "tar";

const root = path.resolve(import.meta.dirname, "..");
const json = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
const reserved = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
export function validatePath(file: string) {
  if (
    file
      .split("/")
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /[<>:"\\|?*\x00-\x1f]|[. ]$/.test(part) ||
          reserved.test(part),
      )
  )
    throw Error("Unsafe archive path");
}
export async function extract(file: string, sha: string, cwd: string) {
  if (fs.statSync(file).size > 200 * 1024 ** 2)
    throw Error("Archive too large");
  const bytes = fs.readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== sha)
    throw Error("Template checksum mismatch");
  if (
    bytes.length % 512 ||
    bytes.subarray(-1024).some(Boolean) ||
    (bytes[0] === 31 && bytes[1] === 139)
  )
    throw Error("Invalid template archive");
  const seen = new Set<string>();
  const names = new Map<string, string>();
  let size = 0;
  await tar.t({
    input: bytes,
    strict: true,
    onEntry(entry) {
      const name = entry.path.replace(/\/$/, "");
      validatePath(name);
      const key = name.normalize("NFC").toLowerCase();
      const segments = name.split("/");
      for (let index = 1; index <= segments.length; index++) {
        const prefix = segments.slice(0, index).join("/");
        const normalized = prefix.normalize("NFC").toLowerCase();
        if (names.has(normalized) && names.get(normalized) !== prefix)
          throw Error("Ambiguous archive path");
        names.set(normalized, prefix);
      }
      size += entry.size;
      if (
        !["File", "Directory"].includes(entry.type) ||
        seen.has(key) ||
        seen.size >= 20000 ||
        size > 200 * 1024 ** 2
      )
        throw Error("Unsafe template entry");
      seen.add(key);
    },
  });
  if (!seen.size) throw Error("Empty template archive");
  await tar.x({ input: bytes, cwd, strict: true });
}
function command(program: string, args: string[], cwd: string) {
  const windows = process.platform === "win32" && program === "pnpm";
  return spawnSync(
    windows ? "cmd.exe" : program,
    windows ? ["/d", "/c", "pnpm", ...args] : args,
    {
      cwd,
      encoding: "utf8",
      stdio: args[0] === "--version" ? "pipe" : "inherit",
    },
  );
}
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" },
      version: { type: "boolean" },
      yes: { type: "boolean" },
      "skip-install": { type: "boolean" },
      "skip-git": { type: "boolean" },
      "template-version": { type: "string" },
      "product-name": { type: "string" },
      "organization-name": { type: "string" },
    },
  });
  if (values.help)
    return console.log(
      "npm create chidelu-frontend@latest <destination> -- [--template-version VERSION] [--product-name NAME] [--organization-name NAME] [--yes] [--skip-install] [--skip-git] [--version] [--help]",
    );
  if (values.version)
    return console.log(json(path.join(root, "package.json")).version);
  if (positionals.length > 1) throw Error("Expected one destination");
  let destination = positionals[0],
    product = values["product-name"],
    organization = values["organization-name"];
  if (!values.yes && !process.env.CI && process.stdin.isTTY) {
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      destination ||= await prompt.question("Project directory: ");
      product ??= await prompt.question("Product name [Acme Platform]: ");
      organization ??= await prompt.question("Organization [Acme Inc.]: ");
    } finally {
      prompt.close();
    }
  }
  if (!destination) throw Error("Specify a project directory");
  const target = path.resolve(destination);
  const name = path.basename(target);
  validatePath(name);
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name) || fs.existsSync(target))
    throw Error("Choose a valid, unused project directory");
  const slug =
    name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "frontend-project";
  if (slug.length > 100) throw Error("Project name too long");
  product = product?.trim() || "Acme Platform";
  organization = organization?.trim() || "Acme Inc.";
  if (
    [product, organization].some(
      (value) => /[\x00-\x1f\x7f]/.test(value) || value.length > 120,
    )
  )
    throw Error("Invalid branding");
  const manifest = json(path.join(root, "templates/manifest.json"));
  const version = values["template-version"] ?? manifest.stable;
  const release = manifest.releases.find(
    (item: { version: string }) => item.version === version,
  );
  if (!release || !/^\d+\.\d+\.\d+$/.test(version))
    throw Error(
      "Unavailable template version. Available versions: " +
        manifest.releases
          .map((item: { version: string }) => item.version)
          .join(", "),
    );
  const parent = path.dirname(target);
  const stage = fs.mkdtempSync(path.join(parent, ".frontend-"));
  const signal = new AbortController();
  const cancel = () => signal.abort();
  process.once("SIGINT", cancel);
  process.once("SIGTERM", cancel);
  const read = (file: string) =>
    fs.readFileSync(path.join(stage, file), "utf8");
  const write = (file: string, data: string) =>
    fs.writeFileSync(path.join(stage, file), data);
  try {
    await extract(
      path.join(root, "templates", version + ".tar"),
      release.sha256,
      stage,
    );
    signal.signal.throwIfAborted();
    const pkg = json(path.join(stage, "package.json"));
    if (
      pkg.engines.node !== release.node ||
      pkg.packageManager !== "pnpm@" + release.pnpm ||
      release.node !== ">=22.13.0"
    )
      throw Error("Incompatible template");
    if (
      !values["skip-install"] &&
      command("pnpm", ["--version"], stage).stdout?.trim() !== release.pnpm
    )
      throw Error("Install pnpm " + release.pnpm + " or use --skip-install");
    pkg.name = slug;
    write("package.json", JSON.stringify(pkg, null, 2) + "\n");
    write("template-release.json", JSON.stringify(release, null, 2) + "\n");
    const tenant = randomUUID();
    const branding: Record<string, string> = {
      PRODUCT_NAME: product,
      ORGANIZATION_NAME: organization,
      PUBLIC_PORTAL_NAME: product,
      COPYRIGHT: organization + " All rights reserved.",
    };
    for (const portal of ["user", "admin", "public"]) {
      const base = "apps/" + portal + "-portal/.env.";
      const example = read(base + "example")
        .replace(
          /^(NEXT_PUBLIC_)?TENANT_ID=.*$/gm,
          (_, prefix) => (prefix ?? "") + "TENANT_ID=" + tenant,
        )
        .replace(/^NEXT_PUBLIC_([A-Z_]+)=.*$/gm, (line, key) =>
          branding[key]
            ? "NEXT_PUBLIC_" +
              key +
              '="' +
              branding[key].replaceAll("$", "\\$") +
              '"'
            : line,
        );
      write(base + "example", example);
      write(base + "local", example);
      write(
        base + "production",
        example
          .split(/\r?\n/)
          .filter((line) => line.startsWith("NEXT_PUBLIC_"))
          .join("\n")
          .replace("APP_ENVIRONMENT=development", "APP_ENVIRONMENT=production")
          .replace("http://localhost:8080", "https://api.example.com")
          .replace("http://localhost:9002", "https://www.example.com")
          .replace("http://localhost:9000", "https://user.example.com") + "\n",
      );
    }
    for (const file of [
      "deploy/stack.env.example",
      "deploy/stack.development.env.example",
    ])
      write(file, read(file).replace(/^TENANT_ID=.*$/m, "TENANT_ID=" + tenant));
    write(
      "README.md",
      "# " +
        product.replace(/[<>]/g, "") +
        "\n\n" +
        organization.replace(/[<>]/g, "") +
        " · Template " +
        version +
        "\n\nCopy each portal .env.example to .env.local and configure the backend and tenant. Run pnpm install --frozen-lockfile then pnpm dev.\n\n[Development](docs/architecture/05-development-and-extension-guide.md) · [Deployment](docs/architecture/10-ci-cd-and-deployment.md)\n\nImage publishing and deployments require explicit configuration. See package license notices.\n",
    );
    if (fs.existsSync(target)) throw Error("Destination already exists");
    signal.signal.throwIfAborted();
    fs.renameSync(stage, target);
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
    if (fs.existsSync(stage))
      fs.rmSync(stage, { recursive: true, force: true });
  }
  if (!values["skip-git"]) {
    const git = command("git", ["init"], target);
    if ((git.error as NodeJS.ErrnoException)?.code === "ENOENT")
      console.warn("Git unavailable. Run git init later.");
    else if (git.status !== 0)
      throw Error("Project created but Git initialization failed");
  }
  if (
    !values["skip-install"] &&
    command("pnpm", ["install", "--frozen-lockfile"], target).status !== 0
  )
    throw Error(
      "Project created at " +
        target +
        " but installation failed. Run pnpm install --frozen-lockfile there.",
    );
  console.log("Created " + target);
}
if (
  process.argv[1] &&
  fs.realpathSync(process.argv[1]) === import.meta.filename
)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
