// The sections of a page: each heading, with its anchor and the text up to the next heading.
// The palette searches the sections of the open page ("On this page"). _src/palette-guides.mjs
// runs the same function in a browser to write the index of each guide (guides/<id>.json).
//
// It has no imports and uses only the DOM, so the build can send its source to a page.

// The parts of a page that are not its text: the bars, the menus, the footer and the palette.
const NOT_TEXT = 'nav, footer, dialog, [role="dialog"], [hidden], [aria-hidden="true"], .cp-host, script, style, noscript, template';
// The parts of a section that are not in its text: code blocks, pictures and controls.
const NOT_IN_TEXT = `${NOT_TEXT}, pre, svg, button, select, textarea, input, .jump`;

const clean = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^[#¶§\s]+|[#¶§\s]+$/g, '')
    .trim();

/** The anchor of a heading: its id, the id in it, or the id of the section that it starts. */
function anchorOf(h) {
  if (h.id) return h.id;
  const inner = h.querySelector('[id]');
  if (inner) return inner.id;
  const link = h.querySelector('a[href^="#"]');
  if (link && link.getAttribute('href').length > 1) return link.getAttribute('href').slice(1);
  const box = h.parentElement;
  if (box && box.id && /^(SECTION|ARTICLE|DIV)$/.test(box.tagName) && box.querySelector('h1, h2, h3, h4') === h) return box.id;
  return '';
}

function shown(h) {
  return h.getClientRects().length > 0;
}

// A panel that a script shows on demand, such as a panel of the Works on rack, is a section of the
// page also while it is hidden. Its data-palette-section gives the title, and its id is the anchor.
const PANEL = '[data-palette-section]';

/** The panel that `h` is the first heading of, or null. */
function panelOf(h) {
  const panel = h.closest(PANEL);
  return panel && panel.querySelector('h1, h2, h3, h4') === h ? panel : null;
}

function listed(h) {
  const panel = panelOf(h);
  if (panel) return !panel.parentElement?.closest(NOT_TEXT);
  return !h.closest(NOT_TEXT) && shown(h);
}

/**
 * The sections of `root`, in the order of the page. Each is
 * `{ id, title, level, text, el, panel }`: `id` is '' when the heading has no anchor, and `panel`
 * is true for the heading of a panel (see PANEL).
 */
export function readSections(root = document.body, { max = 600 } = {}) {
  const doc = root.ownerDocument;
  const heads = [...root.querySelectorAll('h1, h2, h3, h4')].filter(listed);
  const out = [];
  heads.forEach((h, i) => {
    const panel = panelOf(h);
    const title = clean(panel?.dataset.paletteSection) || clean(h.textContent);
    if (!title) return;
    const range = doc.createRange();
    range.setStartAfter(h);
    const next = heads[i + 1];
    if (next) range.setEndBefore(next);
    else range.setEnd(root, root.childNodes.length);
    const part = range.cloneContents();
    for (const node of part.querySelectorAll(NOT_IN_TEXT)) node.remove();
    out.push({
      id: panel?.id || anchorOf(h),
      title,
      level: Number(h.tagName[1]),
      text: clean(part.textContent).slice(0, max),
      el: h,
      panel: Boolean(panel),
    });
  });
  return out;
}

/** The title of the page: its first h1, or the title of the document before " · " or " | ". */
export function pageTitle(doc = document) {
  const h1 = [...doc.querySelectorAll('h1')].find((h) => !h.closest(NOT_TEXT));
  return clean(h1?.textContent) || clean(doc.title.split(/ [·|–-] /)[0]);
}
