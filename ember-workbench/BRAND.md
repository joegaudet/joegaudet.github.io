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
- The brand: the gem (28px) and the name, 17px, weight 600, `#f8fafc`, on one line.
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
  font-weight: 600;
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

The band has two layers, from the bottom up:

1. The ground: `background-color: #0b0b14`.
2. The wood grain: a `div.wood` that is the first child of the band (see section 4).

Do not add a grid of lines or dots, a glow or a colour wash behind the copy or the picture. The
hero picture is the one bright part of the band, and the rest stays quiet.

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

| Part     | Markup                                       | Rule                                                                                                                |
| -------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Eyebrow  | `p.eyebrow`                                  | What the tool is for, and for which versions. Not the name of the tool: the bar has it. Sentence case (section 12). |
| Headline | `h1`, in the colour of the tool              | One sentence. Section 6 gives the rules.                                                                            |
| Lead     | `p.hero-sub`                                 | Two to four sentences. Name the real things.                                                                        |
| Actions  | `.hero-actions`: one button and one `.ghost` | For example "Read the guide" and "GitHub", or "Try the demo".                                                       |
| Install  | `.install`: a pill with `$` and one command  | The command that installs the tool.                                                                                 |

The headline is in the light colour of the tool, all of it. The colour is flat: do not use a
gradient, and do not colour only a part of the headline. The eyebrow and the lead are `#cbd5e1`, so
the headline is the one coloured text. The colour of the tool also shows in the first button, the
active parts of the hero picture and the links.

```css
.hero .eyebrow {
  color: #cbd5e1;
}

.hero h1 {
  /* The light colour of the tool, from the table. */
  color: #38bdf8;
}
```

The colours of the tools now:

| Tool       | Light colour (headline, picture) |
| ---------- | -------------------------------- |
| Workbench  | `#fb923c`                        |
| skillsaw   | `#a9bdd8`                        |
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
| Truss      | `#fdba74`                        |
| Inlay      | `#34d399`                        |
| Biscuit    | `#c084fc`                        |
| Ledger     | `#8fd6a6`                        |
| Railyard   | `#d8b4fe`                        |

A new tool gets a colour that is not in this table, if possible.

## 4. The wood grain

Each hero has a faint wood grain on the ground. The grain is different on each load.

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
- Do not put the grain in the `background` of the band. The band keeps its flat ground there, for a
  page with no grain.

## 5. The hero picture

Each hero has a picture on the right: `figure.hero-art`, and a `figcaption` under it.

- The picture shows the tool at work: a drawing of its UI or of its output, made in HTML and CSS
  (or inline SVG). Examples: the Benchdog flag with its rollout and log, the Jig workshop with a
  story open, the Meridian map with a search and a route, the Switchyard class and its chart.
- The picture is dark, with a 1px border `rgb(255 255 255 / 0.14)`, a radius of 14px and a soft
  neutral shadow, with no colour in it. It uses the colour of the tool for the active parts.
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
| The tools on my bench for ambitious apps.   | The libraries that go in your Ember app.    |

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
- An eyebrow that says the heading again: "Install" on top of "Install". Remove the eyebrow.
- An em dash (—). Use a colon, a comma or a new sentence.

The theme of the family (a bench, joinery, wood) is in the names and in the look. Keep it out of
the headings.

## 7. The footer, the share image and the Workbench page

- The footer comes from the footer kit (`ember-workbench/footer/`). Do not write a footer by hand.
  See `footer/README.md`.
- The share image (`og:image`) is 1200 × 630: the gem and the name at the top, the headline of
  the site, on a flat dark ground. The headline has the light colour of the tool, and there is no glow. Its source is
  `docs/social-card.html`. When the headline changes, render the image again.
- The Workbench page has a card for each tool. Its image comes from `_src/<tool>-card.html` (or
  the social card of the tool) and `_src/render-cards.sh`.
- The Workbench page has three sections: Libraries (`#libraries`), Apps (`#apps`) and Tooling
  (`#tooling`). The `kind` of a tool (in `_tests/tools.mjs` and `footer/family.json`) gives its
  section. Choose the kind with these rules:
  - **Library** (`library`): a package that goes in the Ember app. Its card also goes in a job
    group of Libraries.
  - **App** (`app`): it runs on its own, beside the app. It can also add a package to the app.
  - **Tooling** (`tooling`): it works on the code, its config or its agents. It does not ship in
    the app.
- A tool on the bench stays in the section of its kind, with the "On the bench" badge.

## 8. A new tool: the checklist

1. Choose a slug, a name and a colour (section 3). Make the gem: `logo.svg` (and a favicon).
2. Build the site with Pico and `site.css`, from a sibling site: copy the bar (section 2), the hero
   band (section 3), the grain (section 4) and the section links (section 10).
3. Write the copy with the rules of section 6. Read each heading again and remove each formula.
4. Draw the hero picture (section 5).
5. Add the footer kit and `workbench-footer.json` (section 7).
6. Make the share image.
7. Add the tool to the Workbench: `footer/family.json`, `images/logos/<slug>.svg`, a card on the
   page, and `_tests/tools.mjs`. First choose the section (section 7): Libraries, Apps or
   Tooling. For a library, then choose its job group. Give the tool its `kind` in
   `_tests/tools.mjs` and in `footer/family.json`. Then update the footer copy in each repo.
8. If the tool has server packages, add the Works on rack (section 11).
9. Check the site (section 9).

## 9. Check a site

Before a PR, take a screenshot of the landing page at 1280 × 800 and at 390 × 844, in light and in
dark, and look at each one.

- The bar is the skillsaw bar: dark, 56px, the same type. The brand is on one line.
- The gem shows one time above the fold.
- The hero has the grain and a picture that is not empty. It has no grid and no glow.
- The headline has the light colour of the tool, with no gradient.
- No label is in capitals, and no text is heavier than 600 (section 12).
- The signature detail shows (section 13).
- No part of the page scrolls sideways on a phone (`document.documentElement.scrollWidth` is not
  more than `innerWidth`). A wide table or code block scrolls in its own box.
- The copy has none of the patterns in section 6.
- Each section heading has its "#" link (section 10), and the label of the link has the text of
  the heading.
- Prettier passes on each changed file.

Put the screenshots of the sites side by side when you change more than one. A difference between
the sites is easy to see that way.

## 10. Section links

Each `h2` of a section has a "#" link to its section, at the end of the heading. A reader can copy
the link to share the section. The link shows when the pointer is on the heading and when the link
has focus. On a touch screen it always shows.

```html
<section id="install">
  <h2>Install<a class="section-link" href="#install" aria-label="Link to “Install”">#</a></h2>
</section>
```

- The `href` is the `id` of the section. If the section has no `id`, use the `id` of the heading.
  Do not change an `id` that the page has: the bar and other pages link to it.
- The `aria-label` is "Link to" and the text of the heading in curly quotes. When you change the
  heading, change the label too. Do not put a badge in the label (for example "Built").
- Put no space between the text and the link. The CSS gives the gap.
- Do not add the link to the `h1`, or to a heading in the hero, in the hero picture or in the footer.
- A jump to the link stops below the bar. Give `html` a `scroll-padding-top` of 72px, unless the
  site already has an offset (`scroll-padding-top` on `html`, or `scroll-margin-top` on the targets).

Put this rule in `site.css`, before the bar block. Use the muted colour of the site:
`var(--pico-muted-color)` on a Pico site, `var(--muted-foreground)` on a site with Joinery tokens.

```css
/* The "#" link of a section heading, to share it. It shows on hover or focus. */
.section-link {
  margin-inline-start: 0.4rem;
  color: var(--pico-muted-color);
  font-weight: 400;
  text-decoration: none;
  opacity: 0;
  transition: opacity 0.15s;
}

h2:hover > .section-link,
.section-link:focus-visible {
  opacity: 1;
}

@media (hover: none) {
  .section-link {
    opacity: 0.6;
  }
}
```

## 11. The Works on section

A tool with server packages shows them in a Works on rack: one gem for each host that a package
plugs into, such as Rails, Postgres or Vault. The kit in `works-on/` writes the rack from
`workbench-works-on.json` at the root of the repo. Its README tells the steps.

- Put the rack at the top of the server section, `<section id="servers">`. A site with no server
  section gets one before Install, and the bar gets a Servers link. Keep each `id` that the page
  has. When the server packages are the subject of a section with another id (Formwright:
  `#idempotency`), put the rack at the top of that section. The panels keep the ids
  `servers-<host>`.
- The eyebrow of the section is "Works on". The heading names the hosts, for example "Server
  packages for Rails, Django, FastAPI, Laravel and Node". Do not write "Works on" as the heading.
- Put the hosts in shelves by kind, for example "Command servers" and "Search engines". Put the
  frameworks first.
- List only packages that are in the repo. A package with no release on its registry shows
  "Next release". Run `--registries` after each release, so the versions stay true.
- Do not draw a host gem by hand, and do not use the logo of a host. Add the host to
  `works-on/hosts.json`, and build the gems (`_src/gems/README.md`).
- The text and the tables of the section stay under the rack. Move a code sample of one host into
  the `snippet` of its entry, so the sample shows in its panel. A site that colours its code when
  it builds (Shiki) has no snippets yet: the kit writes a snippet as plain text.
- A package with no release shows its install command with no Copy button, and "After the
  release". A line for a build file (Gradle, Maven) has `"shell": false`, so it has no `$`.
- Each panel has the id `servers-<host>`. A link from another page or from the command palette
  opens that panel.

## 12. Type, labels and motion

- **Weight.** 400 for text, 500 for labels and links, 600 for headings and names. Do not use 700,
  800 or 900. Size shows what is important, not weight. A browser shows `h1` to `h6`, `strong`, `b`
  and `th` at 700, so set them to 600. Load only the weights 400, 500 and 600 of Inter.
- **Labels.** Write each label in sentence case: "Server rendering", not "SERVER RENDERING". Do not
  use `text-transform: uppercase`, and do not add letter spacing. This is for the eyebrow, the
  group labels of a guide, the head of a table and the labels in a picture. A label is 12px or more.
- **Letter spacing.** Only large headings have negative letter spacing. Small text has none.
- **Numbers.** Use `font-variant-numeric: tabular-nums` for numbers in a column.
- **Motion.** Do not loop a motion that shows nothing, such as a pulse or a slow turn. A motion that
  shows how the tool works can loop, such as the data that moves on an edge of Spline.
  `prefers-reduced-motion: reduce` stops all of it.

Use this rule for the eyebrow:

```css
.eyebrow {
  margin: 0 0 0.5rem;
  color: var(--accent);
  font-size: 0.95rem;
  font-weight: 500;
}
```

## 13. The signature detail

The bar, the ground and the grain are the same on each site. One small detail is not: it comes from
the work of the tool, and only that tool has it. A tool has one, not five.

| Tool      | The signature detail                                              |
| --------- | ----------------------------------------------------------------- |
| Workbench | The rack: the gems of the tools on their shelves.                 |
| Skillsaw  | The saw teeth: the lower edge of the hero is a row of teeth.      |
| Spline    | The edge: curved edges with ports, between nodes behind the copy. |

When you change a site, add its detail to this table.

Sections 12 and 13 come from a pass on these sites with
[unslop](https://github.com/heydamir/unslop), a design skill by Damir Sokolovsky (CC BY 4.0).
