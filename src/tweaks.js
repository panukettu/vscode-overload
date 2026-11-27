"use strict";
// Applies the `overload.*` settings to a color theme object. Pure functions,
// no VS Code API, so the transform can be run and checked outside the editor.

/**
 * @typedef {"auto" | "on" | "off" | "black" | "black-shadow" | "light" | "light-shadow"} Borders
 * @typedef {{ swapBackgrounds: boolean, contrast: number, intensity: number, borders: Borders }} OverloadConfig
 */

/** @type {OverloadConfig} */
const DEFAULTS = { swapBackgrounds: false, contrast: 0, intensity: 0, borders: "auto" };
const BORDERS = ["auto", "on", "off", "black", "black-shadow", "light", "light-shadow"];
// top-level key written into tweaked theme files; a file without it is pristine
const MARKER = "overloadTweaks";

// outlines of the workbench parts (cards in the floating-panel layout)
const HARD_BORDERS = [
  "activityBar.border",
  "sideBarActivityBarTop.border",
  "sideBar.border",
  "panel.border",
  "editorGroup.border",
  "statusBar.border",
  "statusBar.debuggingBorder",
  "statusBar.noFolderBorder",
  "titleBar.border",
  "surface.border",
  "modernPanel.border",
  "modernActivityBar.border",
  "sideBySideEditor.horizontalBorder",
  "sideBySideEditor.verticalBorder",
];
// separators inside a part: between tabs, section headers, sticky scroll
const SOFT_BORDERS = [
  "tab.border",
  "editorGroupHeader.tabsBorder",
  "sideBarSectionHeader.border",
  "panelSection.border",
  "panelSectionHeader.border",
  "panelTitle.border",
  "multiDiffEditor.border",
  "sideBarStickyScroll.border",
  "panelStickyScroll.border",
  "editorStickyScroll.border",
  "terminalStickyScroll.border",
];
const SHADOWS = {
  "widget.shadow": "#000000b3",
  "inlineChat.shadow": "#000000b3",
  "scrollbar.shadow": "#00000099",
  "editorStickyScroll.shadow": "#00000099",
  "sideBarStickyScroll.shadow": "#00000099",
  "panelStickyScroll.shadow": "#00000099",
};

/**
 * @param {{ get(key: string): unknown } | Partial<OverloadConfig>} source
 * @returns {OverloadConfig}
 */
function normalize(source) {
  const get = (k) =>
    typeof (/** @type {any} */ (source).get) === "function"
      ? /** @type {any} */ (source).get(k)
      : /** @type {any} */ (source)[k];
  const num = (v) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) : 0;
  const borders = get("borders");
  return {
    swapBackgrounds: get("swapBackgrounds") === true,
    contrast: num(get("contrast")),
    intensity: num(get("intensity")),
    borders: BORDERS.includes(/** @type {string} */ (borders))
      ? /** @type {Borders} */ (borders)
      : "auto",
  };
}

/** @param {OverloadConfig} cfg */
const isDefault = (cfg) =>
  cfg.swapBackgrounds === DEFAULTS.swapBackgrounds &&
  cfg.contrast === DEFAULTS.contrast &&
  cfg.intensity === DEFAULTS.intensity &&
  cfg.borders === DEFAULTS.borders;

// ---------------------------------------------------------------------------
// color math (OKLCH)
// ---------------------------------------------------------------------------

/** @param {unknown} v @returns {{ rgb: string, alpha: string } | null} */
function splitHex(v) {
  if (typeof v !== "string") return null;
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v.trim());
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  return { rgb: "#" + h.slice(0, 6), alpha: h.slice(6) };
}

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** @param {string} rgb "#rrggbb" @returns {[number, number, number]} */
function toOklch(rgb) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(rgb.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

function linearOf(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((x) => x >= -0.0005 && x <= 1.0005);

/** OKLCH to "#rrggbb", lowering chroma until the color fits in sRGB. */
function fromOklch(L, C, H) {
  L = Math.max(0, Math.min(1, L));
  let rgb = linearOf(L, C, H);
  if (!inGamut(rgb)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(linearOf(L, mid, H))) lo = mid;
      else hi = mid;
    }
    rgb = linearOf(L, lo, H);
  }
  return (
    "#" +
    rgb
      .map((x) =>
        Math.round(gam(Math.max(0, Math.min(1, x))) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/**
 * Lightness / chroma remap for `contrast` and `intensity`. Contrast pivots on
 * the editor background: colors darker than it scale down with it, lighter
 * ones are pushed toward (or pulled from) white along a power curve, so text
 * gains separation without clipping and the backgrounds keep their order.
 * Intensity scales chroma.
 * @param {number} Lref editor background lightness
 * @param {OverloadConfig} cfg
 * @returns {(hex: string) => string}
 */
function remapper(Lref, cfg) {
  const c = cfg.contrast / 100;
  const i = cfg.intensity / 100;
  const ref = Math.max(0.01, Math.min(0.9, Lref));
  const refNew = ref * (1 - 0.35 * c);
  const k = 2 ** (1.2 * c);
  return (hex) => {
    const parts = splitHex(hex);
    if (!parts || parts.alpha === "00") return hex;
    const [L, C, H] = toOklch(parts.rgb);
    let L2 = L;
    if (c !== 0) {
      if (L <= ref) L2 = (L * refNew) / ref;
      else {
        const t = (L - ref) / (1 - ref);
        L2 = refNew + (1 - refNew) * (1 - (1 - t) ** k);
      }
    }
    const out = fromOklch(L2, C * (1 + i), H);
    return out + parts.alpha;
  };
}

const withAlpha = (hex, alpha) => (splitHex(hex)?.rgb ?? "#000000") + alpha;

// ---------------------------------------------------------------------------
// theme transform
// ---------------------------------------------------------------------------

/**
 * Swap the editor background with the side bar background everywhere either
 * one is used (tab row, activity bar, shell, panels...), keeping each key's
 * own alpha.
 * @param {Record<string, string>} colors
 */
function swapBackgrounds(colors) {
  const editor = splitHex(colors["editor.background"]);
  const side = splitHex(colors["sideBar.background"]);
  if (!editor || !side || editor.rgb === side.rgb) return colors;
  /** @type {Record<string, string>} */
  const out = {};
  for (const [k, v] of Object.entries(colors)) {
    const p = splitHex(v);
    if (p?.rgb === editor.rgb) out[k] = side.rgb + p.alpha;
    else if (p?.rgb === side.rgb) out[k] = editor.rgb + p.alpha;
    else out[k] = v;
  }
  return out;
}

/**
 * @param {Record<string, string>} colors
 * @param {Borders} mode
 */
function applyBorders(colors, mode) {
  if (mode === "auto") return colors;
  const out = { ...colors };
  let hard;
  let soft;
  if (mode === "off") {
    hard = soft = "#00000000";
  } else if (mode === "on") {
    const own = ["editorGroup.border", "sideBar.border", "panel.border", "surface.border"]
      .map((k) => splitHex(colors[k]))
      .find((p) => p && p.alpha !== "00");
    if (own) hard = own.rgb + own.alpha;
    else {
      const bg = splitHex(colors["editor.background"]);
      const [L, C, H] = toOklch(bg?.rgb ?? "#101010");
      hard = fromOklch(L + 0.13, C * 1.5, H) + "b3";
    }
    soft = withAlpha(hard, "66");
  } else if (mode.startsWith("black")) {
    hard = "#000000";
    soft = "#00000099";
  } else {
    const fg = splitHex(colors["editor.foreground"] ?? colors["foreground"])?.rgb ?? "#ffffff";
    hard = fg + "2e";
    soft = fg + "1a";
  }
  for (const k of HARD_BORDERS) out[k] = hard;
  // never outlined, in any mode: one color draws all four sides of the editor
  // card, and the top edge would run along the tab row
  out["editor.border"] = "#00000000";
  for (const k of SOFT_BORDERS) out[k] = soft;
  if (mode.endsWith("-shadow")) Object.assign(out, SHADOWS);
  return out;
}

/**
 * @param {any} theme parsed color theme (not modified)
 * @param {OverloadConfig} cfg
 * @returns {any} a new theme object carrying the `overloadTweaks` marker
 */
function tweakTheme(theme, cfg) {
  /** @type {Record<string, string>} */
  let colors = { ...theme.colors };
  if (cfg.swapBackgrounds) colors = swapBackgrounds(colors);
  colors = applyBorders(colors, cfg.borders);

  const out = { ...theme, [MARKER]: cfg, colors };
  if (cfg.contrast !== 0 || cfg.intensity !== 0) {
    const editor = splitHex(colors["editor.background"]);
    const remap = remapper(editor ? toOklch(editor.rgb)[0] : 0.16, cfg);
    out.colors = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, remap(v)]));
    if (Array.isArray(theme.tokenColors)) {
      out.tokenColors = theme.tokenColors.map((rule) => {
        if (!rule || typeof rule.settings !== "object") return rule;
        const s = { ...rule.settings };
        if (s.foreground) s.foreground = remap(s.foreground);
        if (s.background) s.background = remap(s.background);
        return { ...rule, settings: s };
      });
    }
    if (theme.semanticTokenColors && typeof theme.semanticTokenColors === "object") {
      out.semanticTokenColors = Object.fromEntries(
        Object.entries(theme.semanticTokenColors).map(([k, v]) => {
          if (typeof v === "string") return [k, remap(v)];
          if (v && typeof v === "object" && typeof v.foreground === "string")
            return [k, { ...v, foreground: remap(v.foreground) }];
          return [k, v];
        }),
      );
    }
  }
  return out;
}

/** JSON with comments and trailing commas (the hand-written themes). */
function parseJsonc(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
    } else {
      out += ch;
      i++;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

module.exports = {
  DEFAULTS,
  BORDERS,
  MARKER,
  HARD_BORDERS,
  SOFT_BORDERS,
  normalize,
  isDefault,
  tweakTheme,
  parseJsonc,
  splitHex,
  toOklch,
};
