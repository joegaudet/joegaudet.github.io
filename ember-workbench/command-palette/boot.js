// Starts the command palette on a Workbench site. This file is small: it connects the search button
// of the bar and the keys, and it loads palette.js (and palette.css) when the browser is idle or on
// the first open.
//
// The Workbench page loads this file itself. On ember-workbench.dev, the middleware adds it (and
// page.css) to each page of each tool site, so the palette is on each site.
//
// - The search button, Cmd+K (Ctrl+K) and "/" open the palette. Esc clears the query, then
//   closes it. On a tool site, boot.js puts the search button in the bar (BRAND.md, section 2).
// - When a site uses Cmd+K or "/" for itself, the site keeps the key. A site search of the
//   Workbench is different: the palette takes the place of a Scribe palette (it searches the same
//   index) and of the search of an Ember guide (Kolay; it searches guides/<id>.json).
// - ?q=realtime opens the palette with a query on the Workbench page, so a search can have a link.
// - ?palette=list, preview or bench chooses the design. The footer of the palette changes it too.
const HUB = new URL('../', import.meta.url).href;
const GLASS =
  'M10.5 3a7.5 7.5 0 0 1 5.96 12.06l4.24 4.23-1.42 1.42-4.23-4.24A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z';
let loading = null;
let palette = null;
let trigger = null;

function load() {
  loading ??= import('./palette.js')
    .then((mod) => mod.loadPalette({ trigger, hubURL: HUB }))
    .then((p) => {
      palette = p;
      window.WorkbenchPalette = p;
      return p;
    })
    .catch((error) => {
      loading = null;
      console.warn('The Workbench palette did not load.', error);
      throw error;
    });
  return loading;
}

// Open at once when the palette is ready: then iOS shows the keyboard, because the focus moves in
// the tap itself.
const open = (text) => (palette ? palette.open(text) : load().then((p) => p.open(text)));
const toggle = () => (palette ? palette.toggle() : load().then((p) => p.toggle()));
const quiet = () => load().catch(() => {});

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function makeButton(tag) {
  const button = document.createElement('button');
  button.className = 'cp-trigger';
  button.type = 'button';
  button.setAttribute('aria-label', 'Search the Workbench');
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GLASS}"/></svg><span class="cp-trigger-label">Search</span><span class="cp-trigger-key" aria-hidden="true"></span>`;
  if (!tag) return button;
  const li = document.createElement(tag);
  li.className = 'cp-trigger-item';
  li.append(button);
  return li;
}

// The places of the search button on a tool site, the first that the page has. `replaces` marks a
// site search that the palette takes the place of: page.css hides it, and the palette takes its keys.
const PLACES = [
  {
    // A Scribe palette in the bar.
    replaces: true,
    find: () => document.querySelector('nav.site-nav [data-scribe-palette]')?.closest('li'),
    put: (li) => li.before(makeButton('li')),
  },
  {
    // The search of an Ember guide (Kolay), in the header of the guide.
    replaces: true,
    find: () => document.querySelector('header.guide-header .guide-search'),
    put: (search) => search.before(makeButton()),
  },
  {
    // The header of an Ember guide with no search of its own: first in its links.
    find: () => document.querySelector('header.guide-header nav'),
    put: (nav) => nav.prepend(makeButton()),
  },
  {
    // The bar of a site (BRAND.md, section 2): before the theme button, else at the end.
    find: () => [...document.querySelectorAll('nav.site-nav ul')].filter((u) => !u.closest('li')).pop(),
    put: (ul) => ul.insertBefore(makeButton('li'), [...ul.children].find((x) => x.querySelector('button')) ?? null),
  },
];

let replacing = false;

// The search controls of the shared header and footer.
const SHARED = '[data-workbench-search]';
const keyName = (mac) => (mac ? '⌘K' : 'Ctrl K');

/** Shows the key on each shared search control. A guide can draw them again, so it runs again. */
function nameKeys(mac) {
  for (const x of document.querySelectorAll(`${SHARED} .wb-search-key:not([data-key])`)) x.dataset.key = keyName(mac);
}

/** Puts the search button in the first place that the page has. False when it has none yet. */
function placeTrigger() {
  // A site with the shared header has its search in the page (footer/footer.mjs). The palette takes
  // the place of a site search there too.
  const own = document.querySelector('[data-workbench-search="header"]') ?? document.querySelector(SHARED);
  if (own) {
    replacing = Boolean(document.querySelector('[data-scribe-palette], .guide-search'));
    if (replacing) document.documentElement.classList.add('cp-replaces-search');
    return own;
  }
  for (const place of PLACES) {
    const at = place.find();
    if (!at) continue;
    place.put(at);
    replacing = Boolean(place.replaces);
    if (replacing) document.documentElement.classList.add('cp-replaces-search');
    return document.querySelector('.cp-trigger');
  }
  return null;
}

const THEME = '.theme-toggle, [data-theme-toggle], [data-site-scheme-toggle], .mode-toggle';

/**
 * When the bar has no room (a phone, a bar with many links), it makes room in steps: the button
 * shows only the glass, then the bar hides its GitHub link, then its theme button. The palette has
 * both: "Open the code on GitHub" and "Change to the dark theme".
 */
function fit(button) {
  // The box that has the width of the window: the container of a bar, or the header of a guide.
  const bar = button.closest('.site-nav .container, header') ?? button.closest('nav');
  const list = button.closest('ul, nav');
  if (!bar || !list) return;
  const items = () => [...list.children];
  const spare = () =>
    [
      items().find((x) => x.matches('a[href*="github.com"]') || x.querySelector('a[href*="github.com"]')),
      items().find((x) => x.matches(THEME) || x.querySelector(THEME)),
    ].filter(Boolean);
  const over = () => {
    if (bar.scrollWidth > bar.clientWidth + 1) return true;
    const edge = bar.getBoundingClientRect().right;
    return items().some((x) => x.getBoundingClientRect().right > edge + 1);
  };
  const check = () => {
    button.classList.remove('is-tight');
    for (const x of list.querySelectorAll('.cp-made-room')) x.classList.remove('cp-made-room');
    for (const x of items()) x.classList.remove('cp-made-room');
    if (!over()) return;
    button.classList.add('is-tight');
    for (const x of spare()) {
      if (!over()) break;
      x.classList.add('cp-made-room');
    }
  };
  check();
  new ResizeObserver(check).observe(bar);
  document.fonts?.ready.then(check);
}

function connect(button, { onHub, mac }) {
  trigger = button;
  if (button.matches(SHARED)) {
    if (palette) palette.trigger = button;
    return; // start() hears its click
  }
  trigger.setAttribute('aria-keyshortcuts', mac ? 'Meta+K /' : 'Control+K /');
  const key = trigger.querySelector('.cp-trigger-key');
  if (key) key.dataset.key = mac ? '⌘K' : 'Ctrl K';
  trigger.addEventListener('click', () => open());
  trigger.addEventListener('pointerenter', quiet, { once: true });
  trigger.addEventListener('focus', quiet, { once: true });
  if (palette) palette.trigger = trigger;
  if (!onHub) fit(trigger);
}

/** The keys: true when the palette took the key. */
function onKey(e) {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggle();
    return true;
  }
  if (e.key === '/' && trigger && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.composedPath()[0]) && !palette?.dialog?.open) {
    e.preventDefault();
    open();
    return true;
  }
  return false;
}

function start() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const onHub = Boolean(document.querySelector('article.card[data-tool]'));
  // One listener for the shared controls, on the document: it works after a guide draws them again.
  // A click with a modifier key stays a link.
  document.addEventListener('click', (e) => {
    const control = e.target.closest?.(SHARED);
    if (!control || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    trigger = control;
    if (palette) palette.trigger = control;
    open();
  });
  nameKeys(mac);
  new MutationObserver(() => nameKeys(mac)).observe(document.body, { childList: true, subtree: true });
  const button = document.querySelector('.cp-trigger') ?? placeTrigger();
  if (button) connect(button, { onHub, mac });
  else {
    // An Ember guide draws its header after this script: wait for it, for 20 seconds at most.
    const watch = new MutationObserver(() => {
      const late = placeTrigger();
      if (!late) return;
      watch.disconnect();
      connect(late, { onHub, mac });
    });
    watch.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => watch.disconnect(), 20000);
  }

  // The keys. A key that the site uses (it calls preventDefault) stays with the site: the listener
  // is on window, so it hears the key last. When the palette takes the place of a site search, it
  // hears the key first, and the site search does not.
  window.addEventListener('keydown', (e) => replacing && onKey(e) && e.stopImmediatePropagation(), true);
  window.addEventListener('keydown', (e) => !replacing && !e.defaultPrevented && onKey(e));

  const q = onHub ? new URLSearchParams(location.search).get('q') : null;
  if (q) open(q);
  else if (navigator.connection?.saveData) return;
  else if ('requestIdleCallback' in window) requestIdleCallback(quiet, { timeout: 4000 });
  else setTimeout(quiet, 2000);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
