# Ember Workbench brand rules

Each Workbench tool has a marketing site. The sites look like one family: the same bar, the same
dark hero, the same footer and the same kind of copy. Each tool has its own colour and its own
picture. Use these rules for a new tool, and when you change a site.

This file is the source of the rules. It is published at https://ember-workbench.dev/BRAND.md.
A repo can tell its agent to read that URL before it changes the site.

The reference site is skillsaw (https://joegaudet.com/skillsaw/). When a rule here is not clear,
do what that site does.

## 1. The gem

- Each tool has one gem: a square icon in its colour. The file is `logo.svg` in the site and
  `ember-workbench/images/logos/<slug>.svg` in this repo.
- The gem shows **one time** in the top of the page: in the bar, next to the name. Do not put a
  second gem in the hero, next to the eyebrow or the headline.
- The footer also shows the gem. That is correct: the footer kit adds it.

## 2. The bar

The bar is the skillsaw bar on each site. It is dark in both themes and it is one piece with the
hero. Do not make a white bar, a grey bar or a bar with a different height.

- `nav.site-nav`, sticky at the top.
- Background `#0b0b14`, a 1px line `rgb(255 255 255 / 0.12)` at the bottom, height 56px.
- The brand: the gem (28px) and the name, 17px, weight 800, `#f8fafc`, on one line.
- The links: 15px, weight 500, `#cbd5e1`; `#f8fafc` on hover. 14px on a phone.
- On a phone, show at most three or four links. Give the other links the class `wide-only`.
- A theme toggle is optional. It uses the same colours as the links.

Put this block at the end of `site.css`. It uses pixels because Pico makes `rem` larger on a wide
screen.

```css
/* The bar is dark in both themes, so it is one piece with the hero. It is the bar of the
   skillsaw site: the same colour, line, height and type on each Workbench site. */
body .site-nav {
  background: #0b0b14;
  border-bottom: 1px solid rgb(255 255 255 / 0.12);
  box-shadow: none;
  color-scheme: dark;
}

body .site-nav > .container {
  min-height: 56px;
  padding-block: 0;
}

body .site-nav ul,
body .site-nav li {
  margin-block: 0;
  padding-block: 0;
}

body .site-nav a,
body .site-nav a:visited {
  color: #cbd5e1 !important;
  font-size: 15px;
  font-weight: 500;
  text-decoration: none;
}

body .site-nav a:hover,
body .site-nav .brand a,
body .site-nav a.brand,
body .site-nav .brand-link,
body .site-nav .brand-link strong {
  color: #f8fafc !important;
}

body .site-nav a.brand,
body .site-nav .brand a,
body .site-nav .brand-link {
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

body .site-nav button,
body .site-nav [role="button"] {
  color: #f8fafc;
  background: rgb(255 255 255 / 0.08);
  border-color: rgb(255 255 255 / 0.12);
}

body .site-nav :focus-visible {
  outline-color: #f8fafc;
}

@media (max-width: 575px) {
  body .site-nav a,
  body .site-nav a:visited {
    font-size: 14px;
  }
}
```

## 3. The hero

The hero is a dark band, `header.hero-band`, right after the bar. It is dark in both themes.

The band has four layers, from the bottom up:

1. The ground: `background-color: #0b0b14`.
2. The wood grain: a `div.wood` that is the first child of the band (see section 4).
3. The grid: `::before`, lines of `rgb(255 255 255 / 0.04)` every 48px, with a radial mask so that
   the grid fades to the edges.
4. The glow: `::after`, a radial gradient in the colour of the tool, at about 0.28 opacity, behind
   the picture.

The content is a grid: one column on a phone, and `1.05fr 1fr` from 992px. The copy is on the
left and the picture is on the right.

```css
.hero-band {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background-color: #0b0b14;
  color: #f8fafc;
}

.hero-band::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background-image:
    linear-gradient(rgb(255 255 255 / 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgb(255 255 255 / 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
  background-repeat: repeat; /* Pico sets no-repeat on pseudo-elements. */
  mask-image: radial-gradient(ellipse at 50% 40%, #000 25%, transparent 75%);
}

.hero-band::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  /* The colour of the tool. */
  background: radial-gradient(
    40rem 28rem at 75% 45%,
    rgb(3 105 161 / 0.28),
    transparent 70%
  );
}

.hero {
  display: grid;
  gap: clamp(2.5rem, 5vw, 4rem);
  align-items: center;
}

@media (min-width: 992px) {
  .hero {
    grid-template-columns: 1.05fr 1fr;
  }
}
```

The parts of the copy column, in this order:

| Part     | Markup                                       | Rule                                                                                    |
| -------- | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Eyebrow  | `p.eyebrow`                                  | What the tool is for, and for which versions. Not the name of the tool: the bar has it. |
| Headline | `h1` with one `span.gradient-text`           | One sentence. Section 6 gives the rules. The full stop is outside the span.             |
| Lead     | `p.hero-sub`                                 | Two to four sentences. Name the real things.                                            |
| Actions  | `.hero-actions`: one button and one `.ghost` | For example "Read the guide" and "GitHub", or "Try the demo".                           |
| Install  | `.install`: a pill with `$` and one command  | The command that installs the tool.                                                     |

The gradient of the accent goes from the light colour of the tool to amber `#fbbf24`:

```css
.gradient-text {
  background: linear-gradient(90deg, #38bdf8, #fbbf24);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
```

The colours of the tools now:

| Tool       | Light colour (gradient, eyebrow) |
| ---------- | -------------------------------- |
| Workbench  | `#fb923c`                        |
| skillsaw   | `#fb7185`                        |
| Benchdog   | `#4ade80`                        |
| Formwright | `#a5b4fc`                        |
| Switchyard | `#818cf8`                        |
| Real Enums | `#2dd4bf`                        |
| Millwork   | `#a3e635`                        |
| Meridian   | `#fb7185`                        |
| Harnessed  | `#a78bfa`                        |
| Jig        | `#38bdf8`                        |
| Till       | `#facc15`                        |
| Spline     | `#f472b6`                        |
| Veneer     | `#f87171`                        |

A new tool gets a colour that is not in this table, if possible.

## 4. The wood grain

Each hero has a faint wood grain under the grid. The grain is different on each load.

Put this markup as the first child of `header.hero-band`:

```html
<div class="wood" aria-hidden="true"></div>
<script>
  // A new wood grain on each load: a random seed and grain size.
  (() => {
    const wood = document.currentScript.previousElementSibling;
    const s = Math.floor(Math.random() * 10000);
    const f = `${(0.0004 + Math.random() * 0.0004).toFixed(5)} ${(0.007 + Math.random() * 0.005).toFixed(4)}`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='900' viewBox='0 0 1600 900' preserveAspectRatio='none'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${f}' numOctaves='2' seed='${s}'/><feColorMatrix type='matrix' values='0 0 0 0 1  0 0 0 0 0.83  0 0 0 0 0.64  1 0 0 0 0'/><feComponentTransfer><feFuncA type='table' tableValues='0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0 0 0.35 1 0.35 0 0'/></feComponentTransfer></filter><rect width='1600' height='900' filter='url(#g)'/></svg>`;
    wood.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  })();
</script>
```

And this rule in `site.css`. Copy the `url(...)` of the fallback grain (for a page with no script)
from the same rule in a sibling site; it is long.

```css
.hero-band > .wood {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: url("…the fallback grain…") center / cover no-repeat;
  opacity: 0.12;
}
```

- Keep the opacity at 0.12. At 0.2 the grain competes with the headline.
- Do not put the grain in the `background` of the band. Some bands have a gradient there, and the
  grain would replace it.

## 5. The hero picture

Each hero has a picture on the right: `figure.hero-art`, and a `figcaption` under it.

- The picture shows the tool at work: a drawing of its UI or of its output, made in HTML and CSS
  (or inline SVG). Examples: the Benchdog flag with its rollout and log, the Jig workshop with a
  story open, the Meridian map with a search and a route, the Switchyard class and its chart.
- The picture is dark, with a 1px border `rgb(255 255 255 / 0.14)`, a radius of 14px and a soft
  shadow. It uses the colour of the tool for the active parts.
- The text in the picture is real: real names from the API, real commands, plausible data. The
  parts of the picture agree (the search result is the place that the pin marks).
- The caption says what it is: "A drawing of … The live demo is …", with a link to the real thing.
- Do not use an iframe, a live demo or a component that a build must make. Before the deploy it
  is empty, and in a screenshot it is empty. Put the live demo lower on the page.
- Do not use a stock photo, a mascot or an illustration with no relation to the tool.
- On a phone the picture is under the copy, and it fits the width. Hide the parts that do not fit
  (for example a sidebar), not the whole picture.

## 6. The copy

The copy says what the tool does, in plain words. It does not read like generated marketing.
All text is in ASD-STE100 Simplified Technical English, as the rest of the Workbench.

**Say what it does.** The headline is one sentence that a new reader understands. It has no pun
and no two-part saying.

| Do not write                                | Write                                       |
| ------------------------------------------- | ------------------------------------------- |
| Hold one part still.                        | A component workshop inside your Ember app. |
| Your API sends strings. Your UI gets enums. | Turn API strings into enums with behaviour. |
| The tools on my bench for ambitious apps.   | The thirteen tools in my Ember tool set.    |

**Make only true claims.** Do not say "every", "any" or "all" when it is not true. Count, or name
the things.

| Do not write             | Write                           |
| ------------------------ | ------------------------------- |
| Any provider             | Eleven location providers       |
| Every component, tested  | A guide page for each component |
| …I use on each Ember app | …in my Ember tool set           |

**Name the real thing.** A heading tells what the section has.

| Do not write                | Write                                      |
| --------------------------- | ------------------------------------------ |
| One protocol, three servers | Server packages for Node, Rails and Python |
| More for Ember              | Other Workbench tools                      |
| Take what you need          | Packages                                   |
| Try it                      | The live demo                              |

**Do not use the formulas.** These patterns make a page read as machine-written:

- "N things, one thing": "Four surfaces, one table", "12 tools, one bench".
- "The X is the Y": "The chart is the code", "The catalog is the contract".
- "X, not Y": "Good joints, not glue", "Ask the value, not the template".
- Two short sentences that make a saying: "Read first. Ask only the gaps."
- Puns on the bench, the shop or the wood: "Stock the bench", "Built on the bench".
- Vague praise: "Audit you can trust", "Fast reads", "UI included".
- An em dash (—). Use a colon, a comma or a new sentence.
- Words that agents use and people do not: "delve", "seamless", "robust", "leverage",
  "crucial", "pivotal", "showcase", "vibrant", "elevate", "unlock", "supercharge".
- A long verb in place of "is" or "has": "serves as", "stands as", "boasts", "features".
- Three items because three sounds complete: "fast, flexible and fun". Keep a list of three only
  when there are three real things.
- A one-line paragraph that says the paragraph before it again: "That is the point."
- Bold on the start of each list item, emoji in a heading, or Title Case in a heading. Headings
  use sentence case.
- Text about the page and not about the tool: "This page shows…", "Below you will find…".

| Do not write                              | Write                            |
| ----------------------------------------- | -------------------------------- |
| Seamlessly leverage a robust grid engine. | A grid engine for Ember.         |
| Switchyard serves as the state layer.     | Switchyard is the state layer.   |
| Fast, flexible and fun.                   | A demo renders one million rows. |
| ## Getting Started With Lattice           | ## Start with Lattice            |

The theme of the family (a bench, joinery, wood) is in the names and in the look. Keep it out of
the headings.

## 7. The footer, the share image and the Workbench page

- The footer comes from the footer kit (`ember-workbench/footer/`). Do not write a footer by hand.
  See `footer/README.md`.
- The share image (`og:image`) is 1200 × 630: the gem and the name at the top, the headline of
  the site, on the dark ground. Its source is `docs/social-card.html`. When the headline changes,
  render the image again.
- The Workbench page has a card for each tool. Its image comes from `_src/<tool>-card.html` (or
  the social card of the tool) and `_src/render-cards.sh`.

## 8. A new tool: the checklist

1. Choose a slug, a name and a colour (section 3). Make the gem: `logo.svg` (and a favicon).
2. Build the site with Pico and `site.css`, from a sibling site: copy the bar (section 2), the hero
   band (section 3) and the grain (section 4).
3. Write the copy with the rules of section 6. Read each heading again and remove each formula.
4. Draw the hero picture (section 5).
5. Add the footer kit and `workbench-footer.json` (section 7).
6. Make the share image.
7. Add the tool to the Workbench: `footer/family.json`, `images/logos/<slug>.svg`, a card on the
   page, and `_tests/tools.mjs`. Then update the footer copy in each repo.
8. Use the type, the code theme and the guide rules of sections 10 to 13.
9. Check the site (section 9).

## 9. Check a site

Before a PR, take a screenshot of the landing page, a guide page with code, and the demo, at
1280 × 800 and at 390 × 844, in light and in dark. Look at each one.

`_tests/measure-sites.mjs` measures the live pages: the fonts, the h1 size, the code font and the
code block in each theme. Run it before and after a site change, and compare the two tables.

- The bar is the skillsaw bar: dark, 56px, the same type. The brand is on one line.
- The gem shows one time above the fold.
- The hero has the grid, the glow, the grain and a picture that is not empty.
- No part of the page scrolls sideways on a phone (`document.documentElement.scrollWidth` is not
  more than `innerWidth`). A wide table or code block scrolls in its own box.
- The copy has none of the patterns in section 6. `skillsaw prose check <file>` finds most of
  them in the HTML or Markdown of a page.
- The type, the code and the guide follow sections 10 to 13. `check.mjs` finds the wrong fonts
  and the wrong code theme in the repo.
- Prettier passes on each changed file.

Put the screenshots of the sites side by side when you change more than one. A difference between
the sites is easy to see that way.

## 10. Type

All sites use two fonts: Inter for the text and JetBrains Mono for code. A site loads no other
family. A demo in a writing system that Inter does not have (Arabic, Hebrew) can add a Noto Sans
family for it.

Load the two fonts with this link, in the `<head>` of the page:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap"
/>
```

The type scale is the scale of the skillsaw site. Copy this block:

```css
:root {
  --font-sans:
    Inter, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue",
    Arial, sans-serif;
  --font-mono:
    "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
body {
  font: 400 1rem/1.65 var(--font-sans);
}
h1,
h2,
h3,
h4 {
  line-height: 1.2;
  letter-spacing: -0.015em;
  text-wrap: balance;
}
.hero h1 {
  /* the landing page: 68px on a wide screen */
  font-size: clamp(2.4rem, 6vw, 4.25rem);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.03em;
}
.section-head h2 {
  /* a section of the landing page */
  font-size: clamp(1.8rem, 4vw, 2.6rem);
  font-weight: 800;
  letter-spacing: -0.025em;
}
.guide h1 {
  /* a guide page: 45px on a wide screen */
  font-size: clamp(2rem, 5vw, 2.8rem);
  font-weight: 800;
  letter-spacing: -0.03em;
}
.guide h2 {
  font-size: 1.6rem;
}
.guide h3 {
  font-size: 1.15rem;
}
code,
pre {
  font-family: var(--font-mono);
}
code {
  font-size: 0.86em;
}
code,
pre {
  /* JetBrains Mono joins |> and => into one glyph. Code must show each character. */
  font-variant-ligatures: none;
}
pre {
  font-size: 0.82rem;
  line-height: 1.7;
}
```

Use the class names of the site. The values must be the same.

## 11. Code

Code uses the GitHub high-contrast pair: `github-light-high-contrast` in the light theme and
`github-dark-high-contrast` in the dark theme. A code block follows the theme of the page. Only a
code block in the dark hero band stays dark in both themes.

- With Shiki, use the two theme names. Highlight at build time when you can, so the page loads no
  highlighter.
- A highlighter of the repo's own (for example the shell highlighter of skillsaw) uses the token
  colours of the pair:

```css
:root {
  --code-bg: light-dark(#ffffff, #0a0c10);
  --code-fg: light-dark(#0e1116, #f0f3f6);
  --code-line: light-dark(#d1d9e0, #3d444d);
  --tok-key: light-dark(#a0111f, #ff9492); /* keywords, operators */
  --tok-fn: light-dark(#622cbc, #dbb7ff); /* functions, commands */
  --tok-str: light-dark(#032563, #addcff); /* strings */
  --tok-num: light-dark(#023b95, #91cbff); /* numbers, constants, variables */
  --tok-com: light-dark(#66707b, #bdc4cc); /* comments */
  --tok-tag: light-dark(#024c1a, #72f088); /* tags, inserted lines */
}
pre {
  padding: 1rem 1.1rem;
  overflow-x: auto;
  border: 1px solid var(--code-line);
  border-radius: 0.7rem;
  background: var(--code-bg);
  color: var(--code-fg);
}
```

`light-dark()` needs `color-scheme: light dark` on `:root`. The theme toggle sets
`color-scheme` to `light` or `dark`. When the toggle puts a class on the page (`.dark`), set
`color-scheme: dark` on that class and `color-scheme: light` on `:root`. With `light dark` on
`:root` there, a light choice on a dark system shows dark code.

A `font` shorthand after this rule sets `font-variant-ligatures` again. Put the ligature rule after
the shorthand.

## 12. Guides

A guide page has the bar, the type, the code and the footer of the landing page.

- The text of a page is 46rem wide or less.
- Each `h2` and `h3` has an anchor link, and `scroll-margin-top` clears the bar.
- The side navigation and the search use the same fonts as the page.
- A code sample that a reader can copy has a copy button.

## 13. Demos

A demo has the bar, the footer, the type and the code of sections 10 and 11. The content of the
demo uses Joinery components and Joinery styles. Its colours can be the colours of the tool.
