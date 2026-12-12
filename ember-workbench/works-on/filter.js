// The Works on filter of the Workbench page. A chip, a gem of the stack picture, the address
// (?on=<host>) or the command palette (the event "workbench:works-on") chooses a host. The page
// then shows only the cards of the tools with a package for that host, and each card shows its
// package and a link to the panel of that host on the site of the tool.
//
// The data is works-on.js, which collect.mjs writes. collect.mjs also writes the filter (hidden
// until this script runs) and the "Works on" row of each card.
import { HOSTS, TOOLS } from './works-on.js';

const filter = document.querySelector('.wo-filter');
const result = filter?.querySelector('.wo-result');
const cards = [...document.querySelectorAll('article.card[data-tool]')];

// The gems that a row hides until the filter chooses their host.
for (const li of document.querySelectorAll('.wo-card li[hidden]')) li.dataset.extra = '';

const known = (on) => typeof on === 'string' && Object.hasOwn(HOSTS, on);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

/** The package line of a card: "Rails: scribe-rails · v1.0.0 · the Rails panel". */
function packageLine(p, tool, entry) {
  const name = HOSTS[entry.host].name;
  const version = entry.version ? `v${entry.version.replace(/^v/, '')}` : 'Next release';
  const link = el('a', `the ${name} panel`);
  link.href = `${tool.site}#servers-${entry.host}`;
  p.replaceChildren(`${name}: `, el('code', entry.package), ` · ${version} · `, link);
}

function render(on) {
  for (const chip of filter?.querySelectorAll('.wo-chip') ?? []) chip.setAttribute('aria-pressed', String(chip.dataset.on === on));
  let shown = 0;
  for (const card of cards) {
    const tool = TOOLS[card.dataset.tool];
    const entry = on ? tool?.entries.find((e) => e.host === on) : null;
    card.hidden = Boolean(on) && !entry;
    if (!card.hidden && on) shown++;
    const row = card.querySelector('.wo-card');
    if (!row) continue;
    for (const li of row.querySelectorAll('li[data-host]')) {
      li.classList.toggle('is-hit', li.dataset.host === on);
      li.hidden = 'extra' in li.dataset && li.dataset.host !== on;
    }
    const p = row.querySelector('.wo-pkg');
    p.hidden = !entry;
    if (entry) packageLine(p, tool, entry);
    else p.replaceChildren();
  }
  // A group with no card in view goes too, so its heading does not stand alone.
  for (const group of document.querySelectorAll('[data-group]')) {
    group.hidden = Boolean(on) && !group.querySelector('article.card[data-tool]:not([hidden])');
  }
  if (!result) return;
  if (!on) {
    result.replaceChildren();
    return;
  }
  const clear = el('button', 'Clear the filter', 'wo-clear');
  clear.type = 'button';
  result.replaceChildren(
    el('strong', `${shown} ${shown === 1 ? 'tool' : 'tools'}`),
    ` ${shown === 1 ? 'has' : 'have'} a package for ${HOSTS[on].name}. The filter hides the other tools. `,
    clear,
  );
}

/** Chooses a host ('' for none), and writes it into the address. */
function choose(on, { hash = location.hash, push = false } = {}) {
  const host = known(on) ? on : '';
  render(host);
  const params = new URLSearchParams(location.search);
  if (host) params.set('on', host);
  else params.delete('on');
  const query = params.toString();
  const url = `${location.pathname}${query ? `?${query}` : ''}${hash}`;
  if (url !== `${location.pathname}${location.search}${location.hash}`) history[push ? 'pushState' : 'replaceState'](history.state, '', url);
}

function showLibraries() {
  document.getElementById('libraries')?.scrollIntoView({ block: 'start' });
}

if (filter) filter.hidden = false;
render(known(new URLSearchParams(location.search).get('on')) ? new URLSearchParams(location.search).get('on') : '');

document.addEventListener('click', (event) => {
  const chip = event.target.closest('.wo-chip');
  if (chip) {
    choose(chip.getAttribute('aria-pressed') === 'true' ? '' : chip.dataset.on);
    return;
  }
  if (event.target.closest('.wo-clear')) {
    choose('');
    filter.querySelector('.wo-chip')?.focus();
    return;
  }
  // A host gem of the stack picture: ?on=<host>#libraries, with no new load of the page.
  const gem = event.target.closest('a.host[href^="?on="]');
  if (gem && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
    event.preventDefault();
    const url = new URL(gem.getAttribute('href'), location.href);
    choose(url.searchParams.get('on'), { hash: '#libraries', push: true });
    showLibraries();
  }
});

// The command palette: the row of a host.
document.addEventListener('workbench:works-on', (event) => {
  choose(event.detail?.on ?? '', { hash: '#libraries', push: true });
  showLibraries();
});

addEventListener('popstate', () => render(known(new URLSearchParams(location.search).get('on')) ? new URLSearchParams(location.search).get('on') : ''));
