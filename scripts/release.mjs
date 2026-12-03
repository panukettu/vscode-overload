// Bumps package.json version, validates/packages the extension, publishes the
// .vsix to both VS Code Marketplace (vsce) and Open VSX (ovsx), then commits,
// tags, and pushes.
//
// Usage:
//   bun run release [patch | minor | major | x.y.z] [--dry-run] [--no-git] [--allow-dirty]

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgPath = join(root, "package.json");
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * Compute the next version from `current` and a bump kind or explicit x.y.z.
 * @param {string} current
 * @param {string} bump
 */
export function nextVersion(current, bump) {
  const cur = SEMVER_RE.exec(current);
  if (!cur) throw new Error(`Invalid current version in package.json: "${current}"`);
  let [major, minor, patch] = cur.slice(1).map(Number);

  if (bump === "patch") return `${major}.${minor}.${patch + 1}`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  if (bump === "major") return `${major + 1}.0.0`;

  const explicit = SEMVER_RE.exec(bump);
  if (!explicit) {
    throw new Error(`Invalid version bump "${bump}". Expected patch, minor, major, or x.y.z.`);
  }
  if (bump === current) {
    throw new Error(`Target version "${bump}" is the same as current version "${current}".`);
  }
  return bump;
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  let bump = "patch";
  let bumpSet = false;
  let dryRun = false;
  let noGit = false;
  let allowDirty = false;
  let help = false;

  for (const arg of argv) {
    if (arg === "--dry-run" || arg === "-n") dryRun = true;
    else if (arg === "--no-git") noGit = true;
    else if (arg === "--allow-dirty") allowDirty = true;
    else if (arg === "--help" || arg === "-h") help = true;
    else if (arg.startsWith("-")) throw new Error(`Unknown flag: ${arg}`);
    else if (!bumpSet) {
      bump = arg;
      bumpSet = true;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }
  return { bump, dryRun, noGit, allowDirty, help };
}

function usage() {
  console.log(
    [
      "Usage: bun run release [patch | minor | major | x.y.z] [options]",
      "",
      "Options:",
      "  -n, --dry-run      Print the steps without changing files or publishing",
      "  --no-git           Skip git commit, tag, and push",
      "  --allow-dirty      Allow running with uncommitted git changes",
      "  -h, --help         Show this help",
    ].join("\n"),
  );
}

/** @param {string} cmd @param {string[]} args @param {{ dryRun?: boolean }} [opts] */
function run(cmd, args, opts = {}) {
  const pretty = [cmd, ...args].join(" ");
  console.log(`\n$ ${pretty}`);
  if (opts.dryRun) return;
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed with exit code ${res.status}: ${pretty}`);
  }
}

/** @param {string} cmd @param {string[]} args */
function capture(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: root, encoding: "utf8" });
  if (res.error) throw res.error;
  return res;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return;
  }

  const originalPkgText = readFileSync(pkgPath, "utf8");
  const pkg = JSON.parse(originalPkgText);
  const current = pkg.version;
  const version = nextVersion(current, opts.bump);
  const tag = `v${version}`;
  const vsix = `${pkg.name}-${version}.vsix`;

  console.log(`Releasing ${pkg.name}: ${current} -> ${version}${opts.dryRun ? " (dry run)" : ""}`);

  // Pre-flight checks
  if (!opts.dryRun && !opts.allowDirty) {
    const status = capture("git", ["status", "--porcelain"]);
    if (status.status !== 0) throw new Error("Failed to check git status.");
    if (status.stdout.trim()) {
      throw new Error(
        "Working tree has uncommitted changes. Commit or stash them first (or pass --allow-dirty).",
      );
    }
  }

  if (!opts.noGit) {
    const existingTag = capture("git", ["rev-parse", "-q", "--verify", `refs/tags/${tag}`]);
    if (existingTag.status === 0) {
      throw new Error(`Git tag ${tag} already exists.`);
    }
  }

  let vsceCmd = ["vsce"];
  if (!opts.dryRun) {
    const vsceCheck = spawnSync("vsce", ["--version"], { cwd: root, encoding: "utf8" });
    if (vsceCheck.error || vsceCheck.status !== 0) {
      const bunxCheck = spawnSync("bunx", ["@vscode/vsce", "--version"], {
        cwd: root,
        encoding: "utf8",
      });
      if (bunxCheck.error || bunxCheck.status !== 0) {
        throw new Error("`vsce` not found in PATH and `bunx @vscode/vsce` failed.");
      }
      vsceCmd = ["bunx", "@vscode/vsce"];
    }
  }

  // Bump package.json version (roll back if pre-publish checks/packaging fail)
  let bumped = false;
  let publishedAny = false;
  try {
    if (!opts.dryRun) {
      pkg.version = version;
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
      bumped = true;
    } else {
      console.log(`\n[dry-run] update package.json version: ${current} -> ${version}`);
    }

    run("bun", ["run", "build"], opts);
    run("bun", ["run", "fmt"], opts);
    run("bun", ["run", "lint"], opts);
    run("bun", ["test"], opts);
    run("bun", ["run", "audit"], opts);
    run(vsceCmd[0], [...vsceCmd.slice(1), "package", "--out", vsix], opts);

    if (!opts.dryRun && !existsSync(join(root, vsix))) {
      throw new Error(`Expected package file was not created: ${vsix}`);
    }

    // Publish to both extension registries
    run(vsceCmd[0], [...vsceCmd.slice(1), "publish", "--packagePath", vsix], opts);
    publishedAny = true;

    try {
      run("bunx", ["ovsx", "publish", vsix], opts);
    } catch (err) {
      console.error(
        `\nPublished to VS Code Marketplace, but Open VSX failed.\n` +
          `Finish manually with: bunx ovsx publish ${vsix}`,
      );
      throw err;
    }

    if (!opts.noGit) {
      run("git", ["add", "package.json", "themes"], opts);
      run("git", ["commit", "-m", `chore: ${version}`], opts);
      run("git", ["tag", tag], opts);
      run("git", ["push"], opts);
      run("git", ["push", "--tags"], opts);
    }

    console.log(`\nReleased ${pkg.name} ${version} (${vsix}) to VS Code Marketplace and Open VSX.`);
  } catch (err) {
    if (bumped && !publishedAny) {
      writeFileSync(pkgPath, originalPkgText);
      console.error(`\nReverted package.json version back to ${current}.`);
    }
    throw err;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`\nRelease aborted: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
