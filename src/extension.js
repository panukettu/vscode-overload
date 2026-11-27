"use strict";
// Applies the `overload.*` settings in one of two ways, picked by
// `overload.config.useColorCustomization`:
//
// - false (default): rewrite the extension's own theme files. VS Code has no
//   API to adjust a color theme at runtime and caches a theme once loaded, so
//   a changed file takes effect after a window reload. The shipped theme files
//   are the pristine source: before the first rewrite each one is copied to
//   global storage (keyed by extension version), and every rewrite starts from
//   that copy. A rewritten file carries an `overloadTweaks` key; a file without
//   it is pristine (fresh install, update, or rebuild). With all settings at
//   their defaults the pristine files are restored byte for byte.
//
// - true: keep the theme files pristine and write the tweaks for the active
//   theme as theme-scoped user customizations (see customize.js). VS Code
//   applies those immediately, at the cost of a generated block in the user
//   settings.json; switching themes moves the block to the new theme.

const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");
const { DEFAULTS, MARKER, normalize, isDefault, tweakTheme, parseJsonc } = require("./tweaks");
const { diffTheme, removeOwned, addOwned } = require("./customize");

const SECTION = "overload";
const LIVE_KEY = "config.useColorCustomization";
const OWNED_STATE = "overload.ownedCustomization";

/** @param {string} file */
const readOrNull = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

/** @param {string} file @param {string} text */
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

/**
 * Remove backup directories left behind by older extension versions.
 * @param {string} root
 * @param {string} keepVersion
 */
function pruneOldBackups(root, keepVersion) {
  try {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== keepVersion) {
        fs.rmSync(path.join(root, entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // non-fatal: ignore cleanup errors
  }
}

/**
 * Bring every theme file in line with `cfg`.
 * @param {vscode.ExtensionContext} context
 * @param {import("./tweaks").OverloadConfig} cfg
 * @returns {{ activeChanged: boolean, failed: string[], pristine: Map<string, string> }}
 */
function syncFiles(context, cfg) {
  const pkg = context.extension.packageJSON;
  /** @type {{ label: string, path: string }[]} */
  const themes = pkg.contributes?.themes ?? [];
  const version = String(pkg.version);
  const baseRoot = path.join(context.globalStorageUri.fsPath, "base");
  const baseDir = path.join(baseRoot, version);
  fs.mkdirSync(baseDir, { recursive: true });
  pruneOldBackups(baseRoot, version);
  const active = vscode.workspace.getConfiguration("workbench").get("colorTheme");

  let activeChanged = false;
  /** @type {string[]} */
  const failed = [];
  /** @type {Map<string, string>} theme label -> pristine file text */
  const pristineByLabel = new Map();
  for (const theme of themes) {
    const file = path.join(context.extensionPath, theme.path);
    const backup = path.join(baseDir, path.basename(file));
    try {
      const current = fs.readFileSync(file, "utf8");
      let pristine;
      if (current.includes(`"${MARKER}"`)) {
        pristine = readOrNull(backup);
        if (pristine === null) throw new Error("no pristine copy");
      } else {
        pristine = current;
        if (readOrNull(backup) !== pristine) writeAtomic(backup, pristine);
      }
      pristineByLabel.set(theme.label, pristine);
      const desired = isDefault(cfg)
        ? pristine
        : JSON.stringify(tweakTheme(parseJsonc(pristine), cfg), null, "\t") + "\n";
      if (desired !== current) {
        writeAtomic(file, desired);
        if (theme.label === active) activeChanged = true;
      }
    } catch (err) {
      console.error(`[overload] ${theme.label}:`, err);
      failed.push(theme.label);
    }
  }
  return { activeChanged, failed, pristine: pristineByLabel };
}

const SETTINGS = /** @type {const} */ ([
  ["colors", "workbench", "colorCustomizations"],
  ["tokens", "editor", "tokenColorCustomizations"],
  ["semantic", "editor", "semanticTokenColorCustomizations"],
]);

/**
 * Write (live mode) or remove (file mode) the theme-scoped customizations for
 * the active theme in the user settings.
 * @param {vscode.ExtensionContext} context
 * @param {import("./tweaks").OverloadConfig | null} cfg null to remove ours
 * @param {Map<string, string>} pristine
 */
async function syncCustomizations(context, cfg, pristine) {
  /** @type {import("./customize").Owned | undefined} */
  const owned = context.globalState.get(OWNED_STATE);
  const read = (section, key) =>
    vscode.workspace.getConfiguration(section).inspect(key)?.globalValue;
  /** @type {import("./customize").Settings} */
  const current = { colors: undefined, tokens: undefined, semantic: undefined };
  for (const [k, section, key] of SETTINGS) current[k] = read(section, key);

  let next = removeOwned(current, owned);
  /** @type {import("./customize").Owned | undefined} */
  let nextOwned;
  const active = vscode.workspace.getConfiguration("workbench").get("colorTheme");
  const text = typeof active === "string" ? pristine.get(active) : undefined;
  if (cfg && !isDefault(cfg) && text !== undefined) {
    const added = addOwned(next, /** @type {string} */ (active), diffTheme(parseJsonc(text), cfg));
    next = added.settings;
    nextOwned = added.owned;
  }

  for (const [k, section, key] of SETTINGS) {
    if (JSON.stringify(next[k]) !== JSON.stringify(current[k])) {
      await vscode.workspace
        .getConfiguration(section)
        .update(key, next[k], vscode.ConfigurationTarget.Global);
    }
  }
  await context.globalState.update(OWNED_STATE, nextOwned);
}

/**
 * @param {vscode.ExtensionContext} context
 * @param {boolean} themeSwitchOnly
 * @param {Map<string, string> | null} cachedPristine
 * @returns {Promise<Map<string, string> | null>}
 */
async function run(context, themeSwitchOnly, cachedPristine) {
  const settings = vscode.workspace.getConfiguration(SECTION);
  const cfg = normalize(settings);
  const live = settings.get(LIVE_KEY) === true;

  // Switching themes only affects live mode; skip re-scanning all theme files
  // on disk so arrow-key previewing in the theme picker stays instant.
  if (themeSwitchOnly && !live) return cachedPristine;

  let activeChanged = false;
  /** @type {string[]} */
  const failed = [];
  let pristine = cachedPristine;

  if (!themeSwitchOnly || !pristine) {
    // live mode keeps the files pristine; switching modes back and forth swaps
    // which of the two carries the tweaks
    const res = syncFiles(context, live ? DEFAULTS : cfg);
    activeChanged = res.activeChanged;
    failed.push(...res.failed);
    pristine = res.pristine;
  }

  try {
    await syncCustomizations(context, live ? cfg : null, pristine);
  } catch (err) {
    console.error("[overload] customizations:", err);
    failed.push("user color customizations");
  }

  if (failed.length) {
    vscode.window.showErrorMessage(
      `overload: could not apply the theme settings to ${failed.join(", ")}. ` +
        "Reinstalling the extension restores the original theme files.",
    );
  }
  if (activeChanged) {
    // not awaited: the toast can stay open indefinitely and must not hold up
    // the next run
    const reload = "Reload Window";
    vscode.window
      .showInformationMessage(
        "overload: theme settings updated. Reload the window to apply them.",
        reload,
      )
      .then((pick) => {
        if (pick === reload) vscode.commands.executeCommand("workbench.action.reloadWindow");
      });
  }
  return pristine;
}

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  // one run at a time; a change during a run triggers one more run after it.
  // A settings write that never settles (seen when settings.json is written
  // by something else at the same moment) must not block later changes, so
  // each run is given up on after a while.
  let running = false;
  let again = false;
  let pendingFull = true;
  /** @type {Map<string, string> | null} */
  let cachedPristine = null;
  const kick = async () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const themeSwitchOnly = !pendingFull;
        pendingFull = false;
        /** @type {NodeJS.Timeout | undefined} */
        let guard;
        await Promise.race([
          run(context, themeSwitchOnly, cachedPristine).then((p) => {
            cachedPristine = p;
          }),
          new Promise((_, reject) => {
            guard = setTimeout(() => reject(new Error("run timed out")), 15000);
          }),
        ])
          .catch((err) => console.error("[overload]", err))
          .finally(() => clearTimeout(guard));
      } while (again);
    } finally {
      running = false;
    }
  };
  const schedule = (delay, full) => {
    if (full) pendingFull = true;
    clearTimeout(timer);
    timer = setTimeout(kick, delay);
  };
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      // the settings UI fires on every keystroke in a number field
      if (e.affectsConfiguration(SECTION)) schedule(400, true);
      // live mode follows the active theme without re-reading every theme file
      else if (e.affectsConfiguration("workbench.colorTheme")) {
        if (vscode.workspace.getConfiguration(SECTION).get(LIVE_KEY) === true) schedule(50, false);
      }
    }),
    { dispose: () => clearTimeout(timer) },
  );
  // after an install / update the theme files are pristine again
  schedule(0, true);
}

function deactivate() {}

module.exports = { activate, deactivate };
