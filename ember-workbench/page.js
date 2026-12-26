// The parts of the Workbench page that need a script: the tags of the order desk, the tabs, Copy
// and the filters of the tools (works-on/filter.js). With no script the page shows each panel and
// each tool, and hides the controls (site.css, html.js).
import './works-on/filter.js';

// ---- the order desk: a tag puts the light on the part that its tool makes ----

const desk = document.querySelector('.desk');
const light = desk.querySelector('.spot');
const note = document.querySelector('.desk-note [role="status"]');
const clear = document.querySelector('[data-desk-clear]');
const START = note.textContent;

function show(id) {
  let tag = null;
  for (const x of desk.querySelectorAll('.desk-tag')) {
    const on = x.dataset.part === id;
    x.setAttribute('aria-pressed', String(on));
    if (on) tag = x;
  }
  light.hidden = clear.hidden = !tag;
  if (!tag) {
    note.textContent = START;
    return;
  }
  const [left, top, width, height] = tag.dataset.box.split(' ');
  Object.assign(light.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  // The words about the tool are those of its row.
  const card = document.getElementById(id);
  const name = Object.assign(document.createElement('b'), { textContent: tag.textContent.trim() });
  const link = Object.assign(document.createElement('a'), {
    className: 'link',
    href: card.querySelector('h4 a').href,
    textContent: `See ${name.textContent}`,
  });
  note.replaceChildren(name, ` makes this part. ${card.querySelector('.card-line').textContent}. `, link);
}

desk.addEventListener('click', (event) => {
  const tag = event.target.closest('.desk-tag');
  if (tag) show(tag.getAttribute('aria-pressed') === 'true' ? '' : tag.dataset.part);
});
clear.addEventListener('click', () => {
  const tag = desk.querySelector('.desk-tag[aria-pressed="true"]');
  show('');
  tag?.focus();
});

// ---- the tabs: a button shows the panels with its name, and hides the others of the section ----

document.addEventListener('click', (event) => {
  const tab = event.target.closest('[data-tab]');
  if (!tab) return;
  for (const x of tab.parentElement.children) x.setAttribute('aria-pressed', String(x === tab));
  for (const x of tab.closest('section').querySelectorAll('[data-panel]')) x.classList.toggle('is-on', x.dataset.panel === tab.dataset.tab);
});

// ---- Copy: the commands without the comment lines ----

document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const text = document
    .querySelector(button.dataset.copy)
    .textContent.split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .join('\n');
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Select and copy';
  }
  setTimeout(() => (button.textContent = 'Copy'), 2000);
});
