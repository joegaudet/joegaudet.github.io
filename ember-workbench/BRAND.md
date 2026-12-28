# Ember Workbench brand rules

Each Workbench tool has a site: a landing page and a guide. All of them, and the Workbench page,
have one design: "one real app". A page is dark and quiet. Its one bright part is a drawing of a
real app, with a tag for each part that the tool makes. Each site has the same header, the same
search and the same footer. Each tool has its own colour and its own gem. Use these rules for a new
tool, and when you change a site.

This file is the source of the rules. A repo can tell its agent to read it, at
https://github.com/joegaudet/joegaudet.github.io/blob/master/ember-workbench/BRAND.md, before it
changes the site.

The reference page is the Workbench page (https://ember-workbench.dev/). The kit in `footer/` has
the shared parts, and `footer/README.md` tells how to use it:

| File          | What it has                                                |
| ------------- | ---------------------------------------------------------- |
| `footer.mjs`  | Writes the header and the footer into each page of a site. |
| `footer.css`  | The look of the header and the footer.                     |
| `landing.css` | The classes of a landing page, all below `.wb-page`.       |
| `guide.css`   | The colours, the type and the columns of a guide.          |
| `family.json` | The tools: the name, the address and the kind of each one. |

Do not copy a rule of the kit into the `site.css` of a repo. When a rule is not right, change the kit.

## 1. The gem

- Each tool has one gem: a square icon in its colour. The file is `logo.svg` in the site and
  `ember-workbench/images/logos/<slug>.svg` in this repo.
- The header shows the gem next to the name of the tool, and the footer shows it again. Do not put
  it next to the headline.
- In the text of a page, a gem goes with the name of its tool: in a list of tools, or on a tag.
- Do not use the gem as a decoration, and do not draw it larger than 44px.

## 2. The header

The kit writes the header. It is the same on a landing page and on a guide, in this order:

1. "Ember Workbench", a link to the Workbench page. On a phone it is only the gem.
2. The gem and the name of the tool. The Workbench page does not have this part.
3. The links: Tools, then Guide (or Docs), Stories, the demo and GitHub, if the site has them.
4. The search.

It is sticky, 60px high, `#1b1c1e`, with a 1px line below it. Below 860px the links go into a Menu
button. Do not add a link, a theme button or a second search to it.

**The search.** One search is on all the sites: the command palette (`command-palette/`). The
header and the footer each have a control for it, `[data-workbench-search]`. Cmd+K, Ctrl+K and "/"
open it too. On a tool site it finds the open page first, then the guide, then the other tools.
With no script the control is a link to the Workbench page. A site that has its own search (Scribe,
or the search of a guide) does not show it: the palette takes its place.

## 3. The page

Put `class="wb-page"` on the element that holds the page, and set the two colours of the tool on it.

```html
<main class="wb-page" style="--a: #db2f80; --at: #eb8db9"></main>
```

**The grid.** The content is 1040px wide and in the middle (`.px`), with 40px at the sides, and 20px
on a phone. The header, the drawing and the footer have the same two edges. A section is
`<section class="px scn" id="…">`, with 112px above it. A heading is at the left. Do not put text in
the middle of the page.

**The top** is `header.px.top`: the headline at the left, and at the right a lead of one or two
sentences and two buttons, `.b1` (light) and `.b2` (dark). There is no small label on top of the
headline. The drawing comes next (section 4).

**The colours.** The page is dark in each theme, so it has no theme button.

| Part                             | Colour                          |
| -------------------------------- | ------------------------------- |
| The ground                       | `#1b1c1e`                       |
| A panel (`.win`), a raised part  | `#232427`, `#2a2b2f`            |
| Text, soft text, muted text      | `#ededee`, `#b5b7bc`, `#a0a3a9` |
| A line                           | white at 8% to 11%              |
| The first button, the focus ring | `#ededee`, `#ffffff`            |

The headline, the links and the buttons do not have the colour of the tool. That colour is only in
the drawing (the active parts and the pins) and on the dots of the steps. A page has no gradient, no
glow, no texture and no colour wash. The colours of each tool:

| Tool       | `--a`     | `--at`    | Tool       | `--a`     | `--at`    |
| ---------- | --------- | --------- | ---------- | --------- | --------- |
| Benchdog   | `#23994c` | `#86c79d` | Marquetry  | `#178277` | `#7fbab4` |
| Biscuit    | `#8f3fd4` | `#c195e7` | Meridian   | `#e0375a` | `#ee91a4` |
| Dovetail   | `#0fa3bd` | `#7bccdb` | Millwork   | `#76a518` | `#b4ce80` |
| Foreman    | `#3f74d8` | `#95b3ea` | Railyard   | `#8a3fcc` | `#bf95e3` |
| Formwright | `#6366f1` | `#a9abf7` | Real Enums | `#14a294` | `#7eccc4` |
| Harnessed  | `#8558ea` | `#bca3f3` | Scribe     | `#3b6fe0` | `#93b0ee` |
| Inlay      | `#12a877` | `#7dcfb4` | Skillsaw   | `#64748b` | `#aab3bf` |
| Jig        | `#1590cf` | `#7ec2e5` | Spline     | `#db2f80` | `#eb8db9` |
| Joinery    | `#d97a16` | `#eab67f` | Switchyard | `#4f6fe8` | `#9eb0f2` |
| Kiln       | `#c96a14` | `#e1ad7e` | Till       | `#bd8514` | `#dbbc7e` |
| Lattice    | `#c13bd6` | `#dd93e8` | Truss      | `#b04a20` | `#d49b84` |
| Ledger     | `#3f9a66` | `#95c7ab` | Veneer     | `#d23b32` | `#e6938e` |
| Lumberyard | `#a26f3c` | `#ccb094` |            |           |           |

`--a` is the colour of the gem, and `--at` is the same colour with 45% white, for text. A new tool
gets a colour that is not in this table, if possible.

**The parts.** Choose the form that fits the content, and do not use one form for each section:

| Class                | Use it for                                                                 |
| -------------------- | -------------------------------------------------------------------------- |
| `.win` with `.pn`    | Two to four things side by side in one panel (`.p2`, `.p3`, `.p4`).        |
| `.win.dl`, `.ls`     | A list of names, each with a sentence.                                     |
| `.side`, `.lft`      | A heading and its text at the left, and the code or the list at the right. |
| `.st5`, `.stv`       | Steps in an order: up to five, and more than five.                         |
| `.g4`, `.words`      | Many short items.                                                          |
| `.tbl`               | A table. It scrolls in its own box.                                        |
| `.hst`               | Hosts, with their gems.                                                    |
| `.pics`              | Real pictures of the product, in dark colours.                             |
| `.win` with `pre.cb` | Code.                                                                      |
| `.rel`               | "Works well with": other tools.                                            |

One panel holds a group of things. Do not make a card for each thing.

## 4. The app at the top, its tags and the live demos

The first thing below the headline is an app that uses the tool, at work. It is there two times: a
drawing in the page, and a live demo that takes its place.

- The drawing is HTML, CSS and inline SVG, 1040px wide: `.stage > .in14 > .fg`. It is in the page from
  the start, so the page is complete with no script, and the share image comes from it.
- The live demo is an Ember component in `_demos/app/demos/<tool>/`, made with the published packages of
  the Workbench. `live-demos/embed.js` puts it over the drawing when it is ready. When a demo does not
  start, the drawing stays.
- The first view of a demo is the same as its drawing: the same parts, places and data. When you change
  one, change the other. The tags stay correct for the two.
- The app is a plain, believable one: an order desk, a delivery map, a review of a pull request. The
  text in it is real: names from the API, real commands, plausible data. The parts agree: the
  order that the table selects is the order that the panel shows.
- A tag (`.tg`) names a part, in the space at the side: a plain name, or the name of the component in
  `code`. A thin line (`.wire`) goes from the tag to a pin (`.pin`) on the part. Use three to nine tags,
  at the left and at the right. A line must not cross text.
- The drawing has `role="img"` and an `aria-label` that says what it shows. It has no headings and no
  controls: a heading in it is a `p`, and a button in it is a `span`.
- Each picture of a product in a page also has a live demo, in `_demos/app/demos/<tool>/<picture>/`. A
  picture with no demo opens at its full size.
- A demo opens at the full size with the button at its top right. On a phone it loads and opens when a
  person taps "Try the demo".
- Each control in a demo works. A demo that plays a record, or that uses a model in place of a server,
  says so: "Recorded run", "Simulated deploy".
- A demo makes no request to a network, has no sound, and does not stop the page from scrolling. Nothing
  moves before a person uses it, but for a view of live data.
- The code of one demo is less than 650 kB with gzip, for its first view (`pnpm test` in `_demos`).
- Do not use a stock photo, a mascot or an illustration with no relation to the tool.

On the Workbench page a tag is the gem and the name of a tool, and it is a button. It puts a light on
the part that the tool makes, and the line below the drawing names the tool and links to it. The rest
of the drawing goes dark. The tags are not in the drawing, so the keyboard and a screen reader find
them. A change of the drawing also needs a change of the `data-box` of its tag.

**On a phone** the tags, the lines and the pins go away. A tool site shows the drawing at 66%, cut at the
right edge. The Workbench page shows four parts of the app, one below the other, each with the name of
its tool.

## 5. Type, labels and motion

- **Fonts.** Mona Sans for text and Geist Mono for code. Load the weights 400 to 600 of Mona Sans, and
  400 to 500 of Geist Mono.
- **Sizes.** The headline is 38px to 66px, a section heading 42px (30px on a phone), a heading in a
  panel 16.5px, text 16px, and small text 13px to 15px. Only a drawing has smaller text.
- **Weight.** 400 for text, 500 for the headline, the section headings and the controls, 600 for names and
  small headings. Do not use 700 or more. Size shows what is important, not weight.
- **Labels.** Write each label in sentence case: "Server rendering", not "SERVER RENDERING". Do not
  use `text-transform: uppercase`, and do not add letter spacing.
- **Letter spacing.** Only large headings have negative letter spacing. Small text has none.
- **Numbers.** Use `font-variant-numeric: tabular-nums` for numbers in a column.
- **Motion.** Do not loop a motion that shows nothing, such as a pulse or a slow turn. A motion that
  shows how the tool works can loop, such as the data that moves on an edge of Spline.
  `prefers-reduced-motion: reduce` stops all of it.
- **Focus.** Each control has a white focus ring, and each control works from the keyboard.

## 6. The copy

The copy says what the tool does, in plain words. It does not read like generated marketing.
All text is in ASD-STE100 Simplified Technical English, as the rest of the Workbench.

**Say what it does.** The headline is one sentence that a new reader understands. It has no pun
and no two-part saying.

| Do not write                                | Write                                          |
| ------------------------------------------- | ---------------------------------------------- |
| Hold one part still.                        | A component workshop inside your Ember app.    |
| Your API sends strings. Your UI gets enums. | Turn API strings into enums with behaviour.    |
| The tools on my bench for ambitious apps.   | The parts of an Ember app, already made to fit |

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
- A small label on top of a heading. The heading is enough: a page has no eyebrow.
- An em dash (—). Use a colon, a comma or a new sentence.

The theme of the family (a bench, joinery, wood) is in the names and in the gems. Keep it out of
the headings.

## 7. The footer, the share image and the Workbench page

- The footer comes from the kit (`ember-workbench/footer/`). Do not write a footer by hand. It has the
  links of the site, the search, all the tools with their gems, the licence and the status page.
- The share image (`og:image`) is 1200 × 630: the gem and the name at the top, and the headline of the
  site, on a flat dark ground, and the drawing of the landing page below. The kit renders it from the
  landing page: `node scripts/workbench-footer/card.mjs docs/site/index.html docs/site/social-card.png`.
  Do not draw it by hand. When the headline or the drawing changes, render the image again.
- The Workbench page has one row for each tool, in the order of `footer/family.json`. The command
  palette, the works-on kit and the tests read the row, so keep its parts:

```html
<article
  class="card"
  id="jig"
  data-tool="jig"
  data-kind="tooling"
  data-image="images/tools/jig.webp"
  style="--tint: var(--jig)"
>
  <div class="card-body">
    <div class="card-title">
      <img src="images/logos/jig.svg" alt="" width="36" height="36" />
      <h4><a href="https://ember-workbench.dev/jig/">Jig</a></h4>
      <span class="version">0.3.0</span>
    </div>
    <p class="card-line">A component workshop inside your app</p>
    <p>The full text of the tool.</p>
    <ul class="card-links">
      <li><a href="https://ember-workbench.dev/jig/">Docs</a></li>
      <li><a href="https://github.com/joegaudet/jig">GitHub</a></li>
      <li><a href="https://www.npmjs.com/package/@jig-ts/ember">npm</a></li>
    </ul>
  </div>
</article>
```

- The row shows the line, of seven words or fewer. The full text is only for the filter and the palette.
  The links show on hover and on focus. All links are absolute.
- The status takes the place of the version: `<span class="preview">Preview</span>`, or
  `<span class="status">Not released yet</span>` with a `p.card-note`. A tool that works without Ember
  also has `<span class="tag-anywhere">Works anywhere</span>`.
- After a release, run `node ember-workbench/_src/versions.mjs`. It writes the versions from npm.
- All the rows are in the HTML. The filters only hide rows, so the page works with no script.
- `data-kind` is the `kind` of the tool in `_tests/tools.mjs` and `footer/family.json`:
  - **Library** (`library`): a package that goes in the Ember app. Its row is in a job group
    (`.cat-group[data-group]`).
  - **App** (`app`): it runs on its own, beside the app. It can also add a package to the app.
  - **Tooling** (`tooling`): it works on the code, its config or its agents. It does not ship in
    the app.

## 8. A new tool: the checklist

1. Choose a slug, a name and a colour (section 3). Make the gem: `logo.svg` (and a favicon).
2. Copy the kit into the repo, and write `workbench-footer.json` with `"header": true`
   (`footer/README.md`).
3. Make the landing page from the classes of `landing.css` (section 3), with the section links
   (section 10).
4. Write the copy with the rules of section 6. Read each heading again and remove each formula.
5. Draw the app, and tag its parts (section 4).
6. Load `guide.css` in the guide (section 12).
7. Make the share image.
8. Add the tool to the Workbench: `footer/family.json`, `images/logos/<slug>.svg`, a row on the page and
   its layer (section 7), the JSON-LD, and `_tests/tools.mjs`. Change the counts in the text and in the
   filters. Give the tool its `kind` in `_tests/tools.mjs` and in `footer/family.json`. Then update the
   copy of the kit in each repo.
9. If the tool has server packages, add the Works on rack (section 11).
10. Check the site (section 9).

## 9. Check a site

Before a PR, take a screenshot of the landing page and of a guide page at 1440 × 900 and at 390 × 844,
and look at each one. Look at 1024px too.

- The header has the Workbench, the tool, the links and the search, on one line. On a phone it has the
  two gems, the name of the tool, the search and Menu.
- The edges of the header, the text, the drawing and the footer are on one line at 1440px.
- The live demo works with a mouse, with the keyboard and on a phone, and its first view is the drawing.
- The drawing is not empty, each line ends on its part, and no tag is cut.
- The page is dark in the light theme too. It has no gradient, no glow and no theme button.
- No label is in capitals, and no text is heavier than 600 (section 5).
- The search opens from the header, from the footer and with Ctrl+K, and it finds a section of the page.
- The page works from the keyboard: each control has its ring, and no focus is on a hidden part.
- No part of the page scrolls sideways at 320, 375, 390, 768 and 1024px
  (`document.documentElement.scrollWidth` is not more than `innerWidth`). A wide table or code block
  scrolls in its own box.
- The copy has none of the patterns in section 6.
- Each section heading has its "#" link (section 10), and the label of the link has the text of
  the heading.
- `node scripts/workbench-footer/footer.mjs --check` and Prettier pass.

Put the screenshots of the sites side by side when you change more than one. A difference between
the sites is easy to see that way.

## 10. Section links

Each `h2` of a section has a "#" link to its section, at the end of the heading. A reader can copy
the link to share the section. The link shows when the pointer is on the heading and when the link
has focus. On a touch screen it always shows.

```html
<section id="install">
  <h2>
    Install<a
      class="section-link"
      href="#install"
      aria-label="Link to “Install”"
      >#</a
    >
  </h2>
</section>
```

- The `href` is the `id` of the section. If the section has no `id`, use the `id` of the heading.
  Do not change an `id` that the page has: the bar and other pages link to it.
- The `aria-label` is "Link to" and the text of the heading in curly quotes. When you change the
  heading, change the label too. Do not put a badge in the label (for example "Built").
- Put no space between the text and the link. The CSS gives the gap.
- Do not add the link to the `h1`, to a drawing or to the footer.
- A jump to the link stops below the header: `landing.css` gives `html` a `scroll-padding-top` of 84px.

Put this rule in `site.css`:

```css
/* The "#" link of a section heading, to share it. It shows on hover or focus. */
.section-link {
  margin-inline-start: 0.35em;
  color: #a0a3a9;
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
  section gets one before Install. Keep each `id` that the page
  has. When the server packages are the subject of a section with another id (Formwright:
  `#idempotency`), put the rack at the top of that section. The panels keep the ids
  `servers-<host>`.
- The heading names the hosts, for example "Server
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
- The Workbench page reads the same data. After a change, run `node ember-workbench/works-on/collect.mjs`:
  it writes the hosts of the filter and the gems in the row of the tool.

## 12. The guide

A guide has the same header, colours and type as the landing page. `guide.css` does the work: load it
after the styles of the guide.

- Set `--wb-tool`, the light colour of the tool (`--at`), on `:root`. The guide uses it for its accents.
- The guide sets the `--g-*` colours, so the examples and the Joinery parts take them too.
- The columns are 200px for the pages and the rest for the text, in the 1040px of the header. Below
  861px the list of the pages goes on top.
- The guide is dark, with no theme button. The class `light` on `:root` still gives the light colours,
  for the tests of the components.
- A guide with its own header component uses the one that the kit writes (a `gts` target with `header`).
- The search of the guide goes away: the palette searches the guide.
