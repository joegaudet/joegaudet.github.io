## Bench release notes

This run is a release of the whole bench. Its notes are at the end of this prompt. Also put them
on the Releases page of the Workbench: `ember-workbench/releases/index.html`.

- If the page does not exist, make it first. Use the same head, header, theme toggle, footer,
  fonts and `ember-workbench/site.css` as `ember-workbench/index.html`, and keep every link and
  asset inside `ember-workbench/` (a test checks this for the Workbench page). Give it a title,
  a canonical URL (https://ember-workbench.com/releases/), a meta description, an
  entry in `ember-workbench/sitemap.xml` (the Workbench sitemap, not the one at the root), and a "Releases" link in the header nav and the footer of the
  Workbench page. Add a test to `_tests/workbench.spec.ts` that the page loads, links back to
  the Workbench, and shows the newest release first. Write the test first and see it fail.
- Add the release at the top of the list, as one `<article>` with an `id` from the date
  (for example `id="2026-12-03"`), a heading with the date, and the notes as HTML. The heading of
  each tool links to the tool's card on the Workbench page (`../#<card id>`) and to its GitHub
  release (`https://github.com/<repo>/releases/tag/v<version>`). Keep the older releases.
- Put each code name in `<code>`. Write no text that is not in the notes, except the
  headings and links.

The bench release notes:
