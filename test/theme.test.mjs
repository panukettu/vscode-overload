import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const {
  DEFAULTS,
  BORDERS,
  HARD_BORDERS,
  SOFT_BORDERS,
  normalize,
  isDefault,
  tweakTheme,
  splitHex,
  toOklch,
} = require("../src/tweaks.js");
const { RULE_TAG, diffTheme, addOwned, removeOwned } = require("../src/customize.js");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const REQUIRED_UI_KEYS = [
  "editor.background",
  "editor.foreground",
  "editor.border",
  "sideBar.background",
  "statusBar.background",
  "modernUI.shellBackground",
  "surface.background",
  "symbolIcon.functionForeground",
  "symbolIcon.classForeground",
  "symbolIcon.interfaceForeground",
  "chat.requestBackground",
  "inlineChat.background",
  "inlineEdit.modifiedBackground",
  "merge.currentHeaderBackground",
  "testing.iconPassed",
  "debugTokenExpression.name",
  "notebook.editorBackground",
  "scmGraph.foreground1",
  "terminalCommandDecoration.successBackground",
  "editorBracketHighlight.foreground4",
  "editorBracketHighlight.foreground6",
];

const REQUIRED_SCOPES = [
  "constant.character.escape",
  "support.type.property-name.json",
  "entity.name.tag.yaml",
  "entity.name.function.macro.rust",
  "entity.name.function.decorator.python",
  "source.shell variable.other.normal",
  "keyword.control.export",
];

describe("theme files integrity", () => {
  const themes = pkg.contributes.themes;

  test("contributes 50 themes", () => {
    expect(themes.length).toBe(50);
  });

  test("semanticTokenScopes does not override nested object-literal keys", () => {
    for (const entry of pkg.contributes.semanticTokenScopes ?? []) {
      expect(entry.scopes?.["property.declaration"]).toBeUndefined();
      expect(entry.scopes?.property).toBeUndefined();
    }
  });

  for (const entry of themes) {
    test(`${entry.label} is valid, complete, and clean`, () => {
      const fullPath = join(root, entry.path);
      const raw = readFileSync(fullPath, "utf8");
      const theme = JSON.parse(raw);

      expect(theme.name).toBe(entry.label);
      expect(theme.type).toBe("dark");
      expect(theme.semanticHighlighting).toBe(true);
      expect(theme.colors["editor.border"]).toBe("#00000000");

      // No deprecated indent guide keys
      expect(theme.colors["editorIndentGuide.background"]).toBeUndefined();
      expect(theme.colors["editorIndentGuide.activeBackground"]).toBeUndefined();

      for (const key of REQUIRED_UI_KEYS) {
        expect(theme.colors[key], `missing UI key ${key}`).toBeDefined();
      }

      // Every UI color is a valid hex color
      for (const [k, v] of Object.entries(theme.colors)) {
        expect(HEX_RE.test(v), `invalid UI color ${k}: ${v}`).toBe(true);
      }

      // Semantic token colors valid and include deprecated strikethrough
      expect(theme.semanticTokenColors["*.deprecated"]).toEqual({ strikethrough: true });
      for (const [k, v] of Object.entries(theme.semanticTokenColors)) {
        if (typeof v === "string") {
          expect(HEX_RE.test(v), `invalid semantic color ${k}: ${v}`).toBe(true);
        } else if (v && typeof v === "object" && v.foreground) {
          expect(HEX_RE.test(v.foreground), `invalid semantic fg ${k}: ${v.foreground}`).toBe(true);
        }
      }

      // TextMate rules: no dead backgrounds, no duplicate exact scopes, valid colors
      const seen = new Set();
      const allScopes = new Set();
      for (const rule of theme.tokenColors) {
        expect(rule.settings.background, `dead background in ${rule.scope}`).toBeUndefined();
        if (rule.settings.foreground) {
          expect(
            HEX_RE.test(rule.settings.foreground),
            `invalid token fg ${rule.scope}: ${rule.settings.foreground}`,
          ).toBe(true);
        }
        const scopes = Array.isArray(rule.scope)
          ? rule.scope.flatMap((s) => s.split(",").map((x) => x.trim()))
          : String(rule.scope ?? "")
              .split(",")
              .map((x) => x.trim());
        for (const sc of scopes) {
          if (!sc) continue;
          expect(seen.has(sc), `duplicate scope "${sc}" in ${entry.label}`).toBe(false);
          seen.add(sc);
          allScopes.add(sc);
        }
      }

      for (const sc of REQUIRED_SCOPES) {
        expect(allScopes.has(sc), `missing required scope "${sc}" in ${entry.label}`).toBe(true);
      }
    });
  }
});

describe("tweaks transform", () => {
  const sample = JSON.parse(
    readFileSync(join(root, "themes/overload-ember-color-theme.json"), "utf8"),
  );
  const vibrancy = JSON.parse(
    readFileSync(join(root, "themes/overload-vibrancy-color-theme.json"), "utf8"),
  );

  test("normalize clamps numbers and validates borders", () => {
    expect(
      normalize({ contrast: 250, intensity: -999, borders: "invalid", swapBackgrounds: 1 }),
    ).toEqual({
      swapBackgrounds: false,
      contrast: 100,
      intensity: -100,
      borders: "auto",
    });
    expect(isDefault(DEFAULTS)).toBe(true);
    expect(isDefault({ ...DEFAULTS, contrast: 10 })).toBe(false);
  });

  test("swapBackgrounds is an involution and preserves alpha", () => {
    const once = tweakTheme(vibrancy, { ...DEFAULTS, swapBackgrounds: true });
    expect(once.colors["editor.background"]).toBe(
      splitHex(vibrancy.colors["sideBar.background"]).rgb + "64",
    );
    expect(once.colors["sideBar.background"]).toBe(
      splitHex(vibrancy.colors["editor.background"]).rgb,
    );
    const twice = tweakTheme(once, { ...DEFAULTS, swapBackgrounds: true });
    expect(twice.colors).toEqual(vibrancy.colors);
  });

  test("all border modes keep editor.border transparent", () => {
    for (const mode of BORDERS) {
      const out = tweakTheme(sample, { ...DEFAULTS, borders: mode });
      expect(out.colors["editor.border"]).toBe("#00000000");
      if (mode === "off") {
        for (const k of [...HARD_BORDERS, ...SOFT_BORDERS]) {
          expect(out.colors[k]).toBe("#00000000");
        }
      }
      if (mode.endsWith("-shadow")) {
        expect(out.colors["widget.shadow"]).toBe("#000000b3");
        expect(out.colors["inlineChat.shadow"]).toBe("#000000b3");
      }
    }
  });

  test("intensity -100 produces greyscale and contrast preserves alpha & transparency", () => {
    const grey = tweakTheme(sample, { ...DEFAULTS, intensity: -100 });
    const [, chroma] = toOklch(splitHex(grey.colors["activityBarBadge.background"]).rgb);
    expect(chroma).toBeLessThan(0.01);

    const hi = tweakTheme(sample, { ...DEFAULTS, contrast: 30, intensity: 20 });
    expect(hi.colors["editor.border"]).toBe("#00000000");
    expect(toOklch(splitHex(hi.colors["editor.background"]).rgb)[0]).toBeLessThan(
      toOklch(splitHex(sample.colors["editor.background"]).rgb)[0],
    );
    expect(toOklch(splitHex(hi.colors["editor.foreground"]).rgb)[0]).toBeGreaterThan(
      toOklch(splitHex(sample.colors["editor.foreground"]).rgb)[0],
    );
  });
});

describe("live user color customization round-trip", () => {
  const sample = JSON.parse(
    readFileSync(join(root, "themes/overload-ember-color-theme.json"), "utf8"),
  );

  test("addOwned and removeOwned preserve user overrides cleanly", () => {
    const cfg = { swapBackgrounds: true, contrast: 15, intensity: 0, borders: "black" };
    const diff = diffTheme(sample, cfg);
    expect(Object.keys(diff.colors).length).toBeGreaterThan(0);
    expect(diff.rules.length).toBeGreaterThan(0);
    expect(diff.rules.every((r) => r.name === RULE_TAG)).toBe(true);

    const userSettings = {
      colors: {
        "[overload ember]": { "editor.background": "#123456" },
        "[Other Theme]": { "editor.background": "#654321" },
      },
      tokens: {
        "[overload ember]": {
          textMateRules: [
            { name: "user-rule", scope: "comment", settings: { foreground: "#ffffff" } },
          ],
        },
      },
      semantic: {
        "[overload ember]": { rules: { function: "#abcdef" } },
      },
    };

    const { settings: applied, owned } = addOwned(userSettings, "overload ember", diff);
    expect(owned).toBeDefined();
    // User overrides win
    expect(applied.colors["[overload ember]"]["editor.background"]).toBe("#123456");
    expect(applied.semantic["[overload ember]"].rules.function).toBe("#abcdef");
    const rules = applied.tokens["[overload ember]"].textMateRules;
    expect(rules[rules.length - 1].name).toBe("user-rule");

    // Removing owned restores exact original user settings
    const restored = removeOwned(applied, owned);
    expect(restored).toEqual(userSettings);
  });

  test("handles malformed non-array textMateRules gracefully", () => {
    const diff = diffTheme(sample, { ...DEFAULTS, contrast: 10 });
    const bad = {
      colors: undefined,
      tokens: { "[overload ember]": { textMateRules: "not-an-array" } },
      semantic: undefined,
    };
    const { settings, owned } = addOwned(bad, "overload ember", diff);
    expect(Array.isArray(settings.tokens["[overload ember]"].textMateRules)).toBe(true);
    const cleaned = removeOwned(settings, owned);
    expect(cleaned.tokens).toBeUndefined();
  });
});
