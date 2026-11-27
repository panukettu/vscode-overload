"use strict";
// The live alternative to rewriting theme files: express the tweaks as
// theme-scoped user customizations (`workbench.colorCustomizations`,
// `editor.tokenColorCustomizations`, `editor.semanticTokenColorCustomizations`),
// which VS Code applies without a reload. Pure functions over plain objects;
// extension.js reads and writes the settings.
//
// Only the active theme is customized, so settings.json carries one block.
// The user's own entries win: keys they already set in the block are left
// alone, and our TextMate rules go before theirs. Ownership is recorded
// (`Owned`: the color keys and semantic selectors we added) and our TextMate
// rules carry a `name` tag, so removing our part leaves exactly what the user
// had.

const { tweakTheme } = require("./tweaks");

const RULE_TAG = "overload.tweaks";

/**
 * @typedef {{ scope: string, colors: Record<string, string | null>, semantic: Record<string, unknown> }} Owned
 *   `colors` / `semantic`: key -> the user's previous value (null if none)
 * @typedef {{ colors: any, tokens: any, semantic: any }} Settings global values of the three settings
 */

/**
 * What the tweaks change in one theme.
 * @param {any} pristine parsed theme
 * @param {import("./tweaks").OverloadConfig} cfg
 */
function diffTheme(pristine, cfg) {
  const tweaked = tweakTheme(pristine, cfg);
  /** @type {Record<string, string>} */
  const colors = {};
  for (const [k, v] of Object.entries(tweaked.colors)) {
    if (pristine.colors?.[k] !== v) colors[k] = v;
  }
  const syntax = cfg.contrast !== 0 || cfg.intensity !== 0;
  const rules = syntax
    ? (tweaked.tokenColors ?? [])
        .filter((r) => r && r.scope && r.settings)
        .map((r) => ({ name: RULE_TAG, scope: r.scope, settings: r.settings }))
    : [];
  /** @type {Record<string, unknown>} */
  const semantic = {};
  if (syntax) {
    for (const [k, v] of Object.entries(tweaked.semanticTokenColors ?? {})) {
      if (JSON.stringify(pristine.semanticTokenColors?.[k]) !== JSON.stringify(v)) semantic[k] = v;
    }
  }
  return { colors, rules, semantic };
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Take our previous customization out of the settings, restoring the user's
 * own values.
 * @param {Settings} s
 * @param {Owned | undefined} owned
 * @returns {Settings}
 */
function removeOwned(s, owned) {
  const out = { colors: clone(s.colors), tokens: clone(s.tokens), semantic: clone(s.semantic) };
  if (!owned) return out;
  const scope = owned.scope;

  const colorBlock = isObj(out.colors?.[scope]) ? out.colors[scope] : null;
  if (colorBlock) {
    for (const [k, prev] of Object.entries(owned.colors)) {
      if (prev === null) delete colorBlock[k];
      else colorBlock[k] = prev;
    }
    if (!Object.keys(colorBlock).length) delete out.colors[scope];
  }

  const tokenBlock = isObj(out.tokens?.[scope]) ? out.tokens[scope] : null;
  if (tokenBlock && Array.isArray(tokenBlock.textMateRules)) {
    tokenBlock.textMateRules = tokenBlock.textMateRules.filter((r) => r?.name !== RULE_TAG);
    if (!tokenBlock.textMateRules.length) delete tokenBlock.textMateRules;
    if (!Object.keys(tokenBlock).length) delete out.tokens[scope];
  }

  const semBlock = isObj(out.semantic?.[scope]) ? out.semantic[scope] : null;
  if (semBlock && isObj(semBlock.rules)) {
    for (const [k, prev] of Object.entries(owned.semantic)) {
      if (prev === null) delete semBlock.rules[k];
      else semBlock.rules[k] = prev;
    }
    if (!Object.keys(semBlock.rules).length) delete semBlock.rules;
    if (!Object.keys(semBlock).length) delete out.semantic[scope];
  }

  for (const k of /** @type {const} */ (["colors", "tokens", "semantic"])) {
    if (isObj(out[k]) && !Object.keys(out[k]).length) out[k] = undefined;
  }
  return out;
}

/**
 * Add the customization for one theme.
 * @param {Settings} s settings with our previous part already removed
 * @param {string} label theme label (the `workbench.colorTheme` value)
 * @param {ReturnType<typeof diffTheme>} diff
 * @returns {{ settings: Settings, owned: Owned | undefined }}
 */
function addOwned(s, label, diff) {
  const scope = `[${label}]`;
  const out = { colors: clone(s.colors), tokens: clone(s.tokens), semantic: clone(s.semantic) };
  /** @type {Owned} */
  const owned = { scope, colors: {}, semantic: {} };
  let any = false;

  if (Object.keys(diff.colors).length) {
    out.colors = isObj(out.colors) ? out.colors : {};
    const hadBlock = isObj(out.colors[scope]);
    const block = hadBlock ? out.colors[scope] : (out.colors[scope] = {});
    let addedColor = false;
    for (const [k, v] of Object.entries(diff.colors)) {
      if (k in block) continue;
      owned.colors[k] = null;
      block[k] = v;
      addedColor = true;
    }
    if (addedColor) any = true;
    else if (!hadBlock && !Object.keys(block).length) delete out.colors[scope];
  }
  if (diff.rules.length) {
    out.tokens = isObj(out.tokens) ? out.tokens : {};
    const block = isObj(out.tokens[scope]) ? out.tokens[scope] : (out.tokens[scope] = {});
    const existing = Array.isArray(block.textMateRules) ? block.textMateRules : [];
    // later rules win, so the user's own rules stay after ours
    block.textMateRules = [...diff.rules, ...existing];
    any = true;
  }
  if (Object.keys(diff.semantic).length) {
    out.semantic = isObj(out.semantic) ? out.semantic : {};
    const hadBlock = isObj(out.semantic[scope]);
    const block = hadBlock ? out.semantic[scope] : (out.semantic[scope] = {});
    const hadRules = isObj(block.rules);
    block.rules = hadRules ? block.rules : {};
    let addedSem = false;
    for (const [k, v] of Object.entries(diff.semantic)) {
      if (k in block.rules) continue;
      owned.semantic[k] = null;
      block.rules[k] = v;
      addedSem = true;
    }
    if (addedSem) any = true;
    else {
      if (!hadRules && !Object.keys(block.rules).length) delete block.rules;
      if (!hadBlock && !Object.keys(block).length) delete out.semantic[scope];
    }
  }
  for (const k of /** @type {const} */ (["colors", "tokens", "semantic"])) {
    if (isObj(out[k]) && !Object.keys(out[k]).length) out[k] = undefined;
  }
  return { settings: out, owned: any ? owned : undefined };
}

module.exports = { RULE_TAG, diffTheme, removeOwned, addOwned };
