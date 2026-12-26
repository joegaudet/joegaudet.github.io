// The filter of the tools on the Workbench page: a text, a kind, a host ("Has a package for"),
// Released and Works without Ember. The filters combine: a row shows when it passes all of them.
//
// The address (?on=<host>) and the command palette (the event "workbench:works-on") also choose a
// host. The row of a tool then shows its package for that host, with a link to the panel of the
// host on the site of the tool.
//
// The data of the hosts is works-on.js, which collect.mjs writes. collect.mjs also writes the host
// buttons and the gems in each row. All the rows are in the HTML: this script only hides rows.
import { HOSTS, TOOLS } from './works-on.js';

const box = document.querySelector('.cat');
const list = box.querySelector('.cat-list');
const field = box.querySelector('.cat-search input');
const status = box.querySelector('.cat-sum [role="status"]');
const clearAll = box.querySelector('.cat-sum [data-clear]');
const none = box.querySelector('.cat-none');
const showAll = box.querySelector('.cat-more');
const cards = [...box.querySelectorAll('article.card[data-tool]')];

const NONE = { text: '', kind: '', host: '', released: false, anywhere: false };
const NOUNS = { '': ['tool', 'tools'], library: ['library', 'libraries'], app: ['app', 'apps'], tooling: ['tool', 'tools'] };
let state = { ...NONE };

const known = (on) => typeof on === 'string' && Object.hasOwn(HOSTS, on);
const hostOfAddress = () => {
  const on = new URLSearchParams(location.search).get('on');
  return known(on) ? on : '';
};
const entryOf = (card, host) => TOOLS[card.dataset.tool]?.entries.find((e) => e.host === host);

/** The words that the text filter searches: the row, the group of the tool, and its hosts. */
const words = new Map(
  cards.map((card) => {
    const text = [...card.querySelectorAll('h4, .card-body > p:not(.card-note)')].map((x) => x.textContent);
    const group = card.closest('.cat-group')?.querySelector('h3')?.textContent;
    const hosts = (TOOLS[card.dataset.tool]?.entries ?? []).map((e) => `${HOSTS[e.host].name} ${e.package}`);
    return [card, [...text, group, ...hosts].join(' ').toLowerCase()];
  }),
);

const passes = (card) =>
  (!state.kind || card.dataset.kind === state.kind) &&
  (!state.host || Boolean(entryOf(card, state.host))) &&
  (!state.released || !card.querySelector('.status')) &&
  (!state.anywhere || Boolean(card.querySelector('.tag-anywhere'))) &&
  state.text.toLowerCase().split(/\s+/).every((word) => words.get(card).includes(word));

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/** The package of a row for the host of the filter, in the place of its gems. */
function showPackage(card) {
  const row = card.querySelector('.wo-card');
  if (!row) return;
  const p = row.querySelector('.wo-pkg');
  const entry = state.host && entryOf(card, state.host);
  row.classList.toggle('has-package', Boolean(entry));
  p.hidden = !entry;
  p.replaceChildren();
  if (!entry) return;
  const link = el('a');
  link.href = `${TOOLS[card.dataset.tool].site}#servers-${entry.host}`;
  link.append(el('code', entry.package), el('span', `, the ${HOSTS[entry.host].name} panel`, 'wo-sr'));
  p.append(link, ' ', el('span', entry.version ? `v${entry.version.replace(/^v/, '')}` : 'Next release', 'wo-version'));
}

function summary(n, filtered) {
  if (!filtered) return `All ${cards.length} tools`;
  const [one, many] = NOUNS[state.kind];
  if (!n) return `No ${one} matches`;
  const host = state.host ? ` ${n === 1 ? 'has' : 'have'} a package for ${HOSTS[state.host].name}` : '';
  const text = state.text.trim() ? `${host && ' and'} ${n === 1 ? 'matches' : 'match'} “${state.text.trim()}”` : '';
  return `${n} ${n === 1 ? one : many}${host}${text}`;
}

function render() {
  let shown = 0;
  for (const card of cards) {
    card.hidden = !passes(card);
    if (!card.hidden) shown++;
    showPackage(card);
  }
  for (const group of list.querySelectorAll('.cat-group')) group.hidden = !group.querySelector('article.card:not([hidden])');
  const filtered = Boolean(state.text.trim() || state.kind || state.host || state.released || state.anywhere);
  box.classList.toggle('is-filtered', filtered);
  for (const b of box.querySelectorAll('[data-pick-kind]')) b.setAttribute('aria-pressed', String(b.dataset.pickKind === state.kind));
  for (const b of box.querySelectorAll('[data-on]')) b.setAttribute('aria-pressed', String(b.dataset.on === state.host));
  for (const b of box.querySelectorAll('[data-only]')) b.setAttribute('aria-pressed', String(state[b.dataset.only]));
  if (field.value !== state.text) field.value = state.text;
  status.textContent = summary(shown, filtered);
  clearAll.hidden = !filtered;
  none.hidden = shown > 0;
  showAll.hidden = filtered || !('short' in list.dataset);
}

/** Changes the filter, and writes the host into the address. */
function change(next, { hash = location.hash, push = false } = {}) {
  state = { ...state, ...next };
  render();
  const url = new URL(location.href);
  if (state.host) url.searchParams.set('on', state.host);
  else url.searchParams.delete('on');
  url.hash = hash;
  if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](history.state, '', url);
}

function showEveryRow() {
  delete list.dataset.short;
  render();
}

/** A link to a tool (#dovetail): its row must show, also when a filter or the short list hides it. */
function showTarget() {
  const card = cards.find((x) => `#${x.id}` === location.hash);
  if (!card || card.checkVisibility()) return;
  if (card.hidden) change(NONE);
  showEveryRow();
  card.scrollIntoView({ block: 'start' });
}

box.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { pickKind, on, only } = button.dataset;
  if (pickKind !== undefined) change({ kind: pickKind });
  else if (on) change({ host: state.host === on ? '' : on });
  else if (only) change({ [only]: !state[only] });
  else if ('showAll' in button.dataset) {
    showEveryRow();
    // The button is gone: go on at the first row that it showed.
    cards.find((x) => !('first' in x.dataset)).querySelector('h4 a').focus({ preventScroll: true });
  } else if ('clear' in button.dataset) {
    change(NONE);
    field.focus();
  }
});
field.addEventListener('input', () => change({ text: field.value }));

// The command palette: the row of a host. It shows all the tools of the host, so the other filters go.
document.addEventListener('workbench:works-on', (event) => {
  const on = event.detail?.on;
  change({ ...NONE, host: known(on) ? on : '' }, { hash: '#libraries', push: true });
  box.scrollIntoView({ block: 'start' });
});

addEventListener('popstate', () => {
  state = { ...state, host: hostOfAddress() };
  render();
});
addEventListener('hashchange', showTarget);

state.host = hostOfAddress();
state.text = field.value; // the browser keeps the text of a field on a reload
render();
showTarget();
