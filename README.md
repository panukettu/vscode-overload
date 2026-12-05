# overload vscode theme

## A vibrant theme for VSCode (best with Solidity/TypeScript)

- For full Solidity semantic highlighting you need [vsc-solidity](https://marketplace.visualstudio.com/items?itemName=0xp.vsc-solidity)
- Optional: the UI font, breadcrumbs styling and macOS window vibrancy need [Custom UI Style](https://marketplace.visualstudio.com/items?itemName=subframe7536.custom-ui-style), see [below](#optional-ui-tweaks-custom-ui-style)

### Default Colors

![Main](assets/preview.png)

### Alt Colors

![Alternative](assets/alt_preview.png)

### Vibrancy

![Vibrancy](assets/vibrancy_preview.png)

### More palettes

Twenty-one variants that step away from the green accent. Each comes as a regular and a `borderless` theme, like the ones above.

- **overload ember**: warm charcoal with an ember-orange accent. Closest to the original: orange keywords, red-pink control flow, sky branches, lime functions, teal types, yellow classes, rose strings.
- **overload graphite**: polished graphite and neon ink. Cool slate-black, coral keywords, pink control flow, violet functions, ice types, lemon classes, green strings.
- **overload violet**: night orchid. Plum-black with a violet cast, orchid keywords, red-pink control flow, aqua functions, sky types, iris-lavender keys, honey classes, apricot strings.
- **overload abyss**: deep sea. A teal-navy background with real color in it, turquoise functions, coral keywords, gold types, pelagic-sky keys, seafoam strings.
- **overload solar**: sunset neon on a dark neutral. Tangerine functions, pink keywords, purple control flow, cyan types, sunset-gold keys, rose strings.
- **overload pink**: a near-black with pinks for structure: hot pink keywords, magenta control flow, ice-cyan functions, lilac types, peach-gold strings.
- **overload blush**: the warm pink take. Rose-tinted charcoal, coral-rose functions, gold keywords, magenta control flow, lilac types, champagne-peach keys, soft sage strings.
- **overload fuchsia**: the cold pink take. Near-black with a faint violet cast, fuchsia functions, violet keywords, crimson control flow, aqua types, icy rose-pink keys, green strings.
- **overload ocean**: in the mold of Material's Deep Ocean. Deep navy-black, blue functions, purple keywords, red control flow, warm gold types, ocean-sky keys, green strings, cyan accent.
- **overload primer**: GitHub Dark lineage. Coral keywords, pink-red control flow, purple functions, ice-cyan types, warm gold keys, light-blue strings, blue accent.
- **overload geist**: Vercel lineage. True neutral black, blue functions, pink keywords, purple control flow, ice-cyan types, amber keys, lemon classes, green strings.
- **overload gemini**: Google Gemini code-block lineage. Soft neutral grey, periwinkle-violet keywords, magenta control flow, soft green functions, orange types, ice-blue keys, amber strings, magenta literals.
- **overload nemesis**: Deeper Gemini lineage. Obsidian-slate code background with crimson-rose import/export keywords, keeping Gemini's periwinkle-violet keywords, magenta control flow, soft green functions, orange types, ice-blue keys and amber strings.
- **overload jade** (reference: Green Enjoyer): deep-green side column on a forest-black editor, mint keywords, seafoam branches and imports, gold functions, celadon-jade keys, periwinkle strings, orchid numbers, lilac properties.
- **overload nebula** (reference: Tokyo Shades): deep-space violet with neon ink: electric-violet keywords, neon-mint functions, electric-lime strings, cosmic orchid keys, starlight-gold numbers.
- **overload ash** (reference: codesandbox): minimal grey-on-grey, lavender keywords, periwinkle branches and imports, chartreuse-lime functions, muted sage strings, sand-gold keys, ice-sky numbers.
- **overload amethyst** (reference: Aura): violet-black, purple keywords, iris-indigo branches and imports, peach-gold functions, neon-mint strings, ice-blue keys, orchid numbers, pink-lilac properties.
- **overload canopy** (reference: NVIDIA Green Pro): deep forest-black, NVIDIA lime-green keywords, emerald branches and sage-mint imports, chartreuse functions, emerald strings, amber control flow, sunlit-gold keys, eucalyptus numbers.
- **overload moss** (reference: NVIDIA Green Pro): NVIDIA Green Pro palette on a higher-contrast forest-black workbench: green keywords and sage-mint imports, sunlit chartreuse functions, olive-lime strings, mint-jade keys, amber control flow, warm gold numbers.
- **overload oxide**: copper and its patina. An oxblood-brown black with warm cream text, verdigris keywords and accent, oxidized-copper functions, steel-blue types, antique-brass keys, patina green strings, lilac numbers.
- **overload garnet**: wine-black with a warm red cast and a coral accent.
- **overload verdigris**: deep patina teal-black with burnished copper keywords, verdigris functions, parchment-lime strings, sea-glass types and antique-gold keys.

Every palette follows the same system as the original overload, only the hues change. The syntax colors come from a dozen family hues, and each role is a fixed lightness / chroma step of its family, measured from the original theme:

- keywords split by what they do: declarations (`const`, `function`, `class`) in one hue, control-flow exits (`return`, `throw`, `await`, `async`, `try` / `catch`) in a second, branching (`if`, `for`, `while`, `switch`, `&&`, `===`, `new`, `typeof`, and `const` / `let` inside blocks) in a third. `return` gets lighter inside a function and lighter again in a nested one.
- related things share a hue: a function name, its calls, methods, library functions like `forEach` and the function's parameters are all shades of one color; types, generics and library types another.
- different areas stay apart: the `function` keyword never looks like the function name, strings never share the function hue.
- plain variables are near-neutral and locals inside a function body drop to a muted grey, so calls and signatures stand out. Parameters are italic everywhere, so you can see where a function's inputs are used without another color.
- keywords sit at a deeper lightness than identifiers, and chroma is pushed to the edge of the sRGB gamut; blues and violets are made a little darker so they keep their color.

All of them are generated from OKLCH palettes in [scripts/build-themes.mjs](scripts/build-themes.mjs); edit the palette and run `bun run build` to regenerate the generated JSON files. `bun run audit` checks every palette for low-contrast roles, for syntax areas that sit too close in color (keyword vs function name, `return` vs `if`, strings vs calls) and for related roles that drift apart, with the original overload hues as the reference. `bun test` validates all 50 themes and the runtime tweak engine.

### Layout

Every variant uses three backgrounds: the editor, a step of its own so the code area reads as a separate card; the side bar (explorer); and the frame (title bar, status bar and the gaps between panels). The activity bar strip at the bottom of the side bar matches the status bar below it, and the editor tab row matches the activity bar. The editor panel is never outlined, so no line runs along the top of the tab row, whatever `overload.borders` is set to. This holds in the classic layout and in the floating-panel layout (`"workbench.experimental.modernUI": true`). Regular variants outline the other panels and share the frame color with the side bar; in the `borderless` ones the frame is a step darker and the gaps between the panels are the separator.

### Theme settings

The themes can be tweaked from your `settings.json` (or the Settings UI, search `overload`). They apply to every overload variant:

```jsonc
{
  // the editor takes the side bar / tab row background and vice versa
  "overload.swapBackgrounds": false,
  // -100..100 (%): positive = darker backgrounds, brighter text and syntax
  "overload.contrast": 0,
  // -100..100 (%): color intensity of syntax, accents and background tints
  "overload.intensity": 0,
  // "auto" | "on" | "off" | "black" | "black-shadow" | "light" | "light-shadow"
  "overload.borders": "auto",
  // how the above is applied, see below
  "overload.config.useColorCustomization": false,
}
```

- `borders`: `auto` keeps what the variant does (outlines for regular, none for `borderless`); `on` outlines the panels in every variant; `off` removes outlines and separators; `black` / `light` draw black or light translucent outlines; the `-shadow` forms also add stronger drop shadows under widgets and sticky scroll.
- Small `contrast` / `intensity` steps (±10 to ±30) go a long way.

VS Code has no API for adjusting a color theme at runtime, so the settings are applied in one of two ways, picked by `overload.config.useColorCustomization`:

- `false` (default): the extension rewrites its own theme files from the shipped originals and asks you to reload the window. Your `settings.json` stays untouched. With every setting back at its default the original files are restored exactly as shipped. After an extension update your settings are applied again on the next start, with the same reload prompt.
- `true`: the theme files stay as shipped and the tweaks for the active theme are written to your user `workbench.colorCustomizations`, `editor.tokenColorCustomizations` and `editor.semanticTokenColorCustomizations` as a `"[overload …]"` block. Changes apply immediately, no reload, and the block moves along when you switch themes. The cost is a generated block in `settings.json` (a few dozen keys for `swapBackgrounds` / `borders`, a few hundred entries once `contrast` / `intensity` touch the syntax colors). Entries you wrote yourself in those settings, including in the same `[overload …]` block, are kept and win over the generated ones.

### Recommended companion settings

The theme does not override your editor settings on install. If you want the look from the screenshots, pair it with:

- [Ubuntu Mono & Roboto Mono](https://github.com/lemeb/a-better-ligaturizer/tree/master/output-fonts) as editor / terminal fonts.
- [Material Icon Theme](https://marketplace.visualstudio.com/items?itemName=PKief.material-icon-theme) for file icons and `"workbench.activityBar.location": "bottom"` for the bottom activity bar strip.

### Optional UI tweaks (Custom UI Style)

Earlier versions used the APC Customize UI++ extension, which no longer works with current VSCode. VSCode has no built-in way to restyle the UI with CSS or change the window itself, so the remaining tweaks (UI font, breadcrumbs styling, diff markers and vibrancy) now use [Custom UI Style](https://marketplace.visualstudio.com/items?itemName=subframe7536.custom-ui-style). It's optional and **patches VSCode's own files**, so read its README first. After editing the settings, run `Custom UI Style: Reload` from the command palette.

_settings.json_

```json
{
  "custom-ui-style.font.sansSerif": "Roboto Mono",
  "custom-ui-style.font.monospace": "Ubuntu Mono",
  "custom-ui-style.stylesheet": {
    ".sidebar.right > .composite.title": {
      "position": "absolute"
    },
    ".tabs-and-actions-container > .inline-tabs-placeholder": {
      "position": "absolute"
    },
    ".monaco-scrollable-element.modified-in-monaco-diff-editor.vs": {
      "display": "none"
    },
    ".monaco-editor .insert-sign": {
      "color": "#81ff89",
      "opacity": "1 !important",
      "font-weight": "700",
      "margin-left": "3px"
    },
    ".monaco-editor .delete-sign": {
      "color": "red",
      "opacity": "1 !important",
      "font-weight": "bold"
    },
    ".monaco-breadcrumbs": {
      "font-size": "11px",
      "letter-spacing": "0.2px",
      "font-family": "'Roboto Mono'",
      "font-weight": "400"
    },
    ".breadcrumbs-below-tabs": {
      "display": "flex",
      "height": "27px",
      "align-items": "center",
      "justify-content": "center"
    },
    ".monaco-breadcrumb-item + .outline-element:has(.outline-element-label) > *": {
      "position": "absolute",
      "right": "15px",
      "color": "#12ff89 !important"
    },
    ".monaco-breadcrumb-item + .outline-element:has(.outline-element-label) > .codicon": {
      "display": "none"
    },
    ".monaco-breadcrumb-item:has([class*='-file']) > :first-of-type": {
      "color": "#98ff7c !important"
    },
    ".monaco-breadcrumb-item:not(:has([class*='-file'])) > .codicon:last-child:before": {
      "display": "flex",
      "align-items": "flex-start",
      "justify-items": "flex-start",
      "content": "'/'",
      "margin": "0 1px 0 1px",
      "font-size": "16px",
      "height": "18px",
      "color": "#95aeb4"
    },
    ".monaco-breadcrumb-item:has(.codicon[class*='codicon-symbol'])": {
      "color": "#A1F4AD !important"
    },
    ".monaco-breadcrumb-item:has(.codicon[class*='codicon-symbol']):last-of-type": {
      "color": "#FFFFC6 !important"
    },
    ".monaco-breadcrumb-item:has(.codicon[class*='codicon-symbol']):before": {
      "margin": "0 9px 0 9px",
      "min-width": "20px",
      "margin-top": "1.5px",
      "height": "25px !important",
      "display": "flex",
      "align-items": "flex-start",
      "content": "'⇢'",
      "font-size": "17px",
      "color": "#CBff7b !important"
    },
    ".monaco-breadcrumb-item:has([class*='codicon-symbol']) > .codicon:last-child:before": {
      "content": "''"
    },
    ".monaco-breadcrumb-item:has([class*='-file']) .codicon:last-child:before": {
      "content": "' '"
    }
  }
}
```

#### Vibrancy themes (macOS)

The `overload vibrancy` themes use translucent backgrounds, so they only look right when the window itself is transparent. Add this too:

```json
{
  "custom-ui-style.electron": {
    "opacity": 0.97,
    "frame": false,
    "transparent": true,
    "vibrancy": "hud",
    "visualEffectState": "active"
  }
}
```

`"frame": false` hides the native title bar and traffic light buttons. Remove it if you want to keep them.
