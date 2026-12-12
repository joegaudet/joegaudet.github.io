// The command palette of the Workbench page. boot.js loads this file on the first open, or when
// the browser is idle. The palette finds a tool by its name or by a thing that it provides
// (terms.js), and opens its site, its docs or its code. It also runs a few commands of the page.
//
// It has three designs. Each design shows the same results and uses the same keys:
// - list: one column of rows. A row shows what the tool provides that matches the query.
// - preview: the rows on the left, and the selected tool on the right, with all that it provides.
// - bench: the gems of all the tools, on dark shelves. The tools that match light up.
import { TERMS } from './terms.js';
import { marksOf, prepareItem, search, segments, toolFields } from './search.js';

export const DESIGNS = [
  { id: 'list', label: 'List' },
  { id: 'preview', label: 'Preview' },
  { id: 'bench', label: 'Bench' },
];
const DESIGN_KEY = 'wb-palette-design';
const SECTIONS = { libraries: ['library', 'Libraries'], apps: ['app', 'Apps'], tooling: ['tooling', 'Tooling'] };
const LINK_ACTIONS = {
  Docs: 'Read the docs',
  Guide: 'Read the guide',
  Stories: 'See the stories',
  Demo: 'Try the demo',
  App: 'Open the app',
  GitHub: 'Open the code on GitHub',
  npm: 'See the package on npm',
};
const SEARCH_PATH =
  'M10.5 3a7.5 7.5 0 0 1 5.96 12.06l4.24 4.23-1.42 1.42-4.23-4.24A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z';

// ---- small DOM helpers ----

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function icon(path, cls = 'cp-icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', path);
  svg.append(p);
  return svg;
}

function gem(tool, size) {
  const img = el('img', 'cp-gem');
  img.src = tool.logo;
  img.alt = '';
  img.width = size;
  img.height = size;
  return img;
}

/** Puts `text` in `parent`, with a <mark> on each range. */
function marked(parent, text, ranges) {
  for (const [part, mark] of segments(text, ranges)) parent.append(mark ? el('mark', null, part) : part);
  return parent;
}

const kbd = (text) => el('kbd', null, text);

// ---- the data: the cards of the page, and the terms ----

/** One record for each tool card on the page, in the order of the page. */
export function readTools(doc = document) {
  return [...doc.querySelectorAll('article.card[data-tool]')].map((card) => {
    const id = card.dataset.tool;
    const [kind, kindLabel] = SECTIONS[card.closest('section[id]')?.id] ?? SECTIONS.libraries;
    const h4 = card.querySelector('h4');
    const links = [...card.querySelectorAll('.card-links a')].map((a) => ({ label: a.textContent.trim(), href: a.href }));
    const terms = TERMS[id] ?? { install: null, provides: [] };
    const npm = links.find((l) => l.label === 'npm');
    const npmName = npm ? decodeURIComponent(new URL(npm.href).pathname.replace(/^\/package\//, '')) : null;
    const packages = [...new Set([...(terms.install ?? '').split(/\s+/).filter((w) => w.startsWith('@')), npmName].filter(Boolean))];
    return {
      id,
      name: h4.textContent.trim(),
      kind,
      kindLabel,
      group: card.closest('[data-group]')?.querySelector('.group-head h3')?.textContent.trim() ?? null,
      description: card.querySelector('.card-body > p:not([class])')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      note: card.querySelector('.card-note')?.textContent.trim() ?? null,
      badges: [...card.querySelectorAll('.card-title .preview, .card-title .status, .card-title .tag-anywhere')].map((b) => ({
        text: b.textContent.trim(),
        cls: b.className,
      })),
      logo: card.querySelector('.card-title img')?.getAttribute('src'),
      image: card.querySelector('img.hero-img')?.getAttribute('src'),
      href: h4.querySelector('a')?.href ?? links[0]?.href ?? `#${id}`,
      links,
      install: terms.install,
      provides: terms.provides,
      packages,
    };
  });
}

/** The things that a reader can do with a tool, the main one first. */
function toolActions(tool, ui) {
  const actions = [{ id: 'open', label: `Open ${tool.name}`, hint: new URL(tool.href).pathname, href: tool.href }];
  for (const link of tool.links) {
    if (link.href === tool.href) continue;
    actions.push({
      id: link.label.toLowerCase(),
      label: LINK_ACTIONS[link.label] ?? `Open ${link.label}`,
      hint: new URL(link.href).host,
      href: link.href,
    });
  }
  if (tool.install)
    actions.push({ id: 'install', label: 'Copy the install command', hint: tool.install, run: () => ui.copy(tool.install) });
  actions.push({ id: 'card', label: 'Show the card on this page', hint: `#${tool.id}`, run: () => ui.showCard(tool) });
  return actions;
}

/** The commands of the page. */
function pageCommands(ui) {
  const root = document.documentElement;
  const dark = root.dataset.themeActive === 'dark';
  const sections = [
    ['fit', 'How they fit'],
    ['libraries', 'Libraries'],
    ['apps', 'Apps'],
    ['tooling', 'Tooling'],
    ['install', 'Install'],
  ].filter(([id]) => document.getElementById(id));
  const libraries = document.querySelector('#install-libraries');
  return [
    ...sections.map(([id, label]) => ({
      id: `go-${id}`,
      title: `Go to ${label}`,
      keywords: ['section', 'jump', 'scroll'],
      glyph: '#',
      run: () => ui.goTo(id),
    })),
    {
      id: 'theme',
      title: dark ? 'Change to the light theme' : 'Change to the dark theme',
      keywords: ['theme', 'dark', 'light', 'mode', 'colour', 'color'],
      glyph: '◐',
      stay: true,
      run: () => document.querySelector('.theme-toggle')?.click(),
    },
    libraries && {
      id: 'copy-libraries',
      title: 'Copy the install commands of the libraries',
      keywords: ['install', 'npm', 'copy', 'all'],
      glyph: '$',
      stay: true,
      run: () =>
        ui.copy(
          libraries.textContent
            .split('\n')
            .filter((line) => line && !line.startsWith('#'))
            .join('\n'),
          'the install commands of the libraries',
        ),
    },
    {
      id: 'knowledge-base',
      title: 'Open the knowledge base',
      keywords: ['docs', 'pages', 'adr', 'prd', 'search'],
      glyph: '¶',
      href: new URL('knowledge-base/', location.href).href,
    },
  ].filter(Boolean);
}

// ---- the palette ----

export function createPalette({ trigger } = {}) {
  const tools = readTools();
  const index = tools.map((tool) => prepareItem(tool, toolFields(tool)));
  let dialog, input, list, preview, detail, stepChip, status, designButtons, actionsButton;
  let design = initialDesign();
  let options = [];
  let active = -1;
  let step = null; // the tool whose actions show, or null
  let lastResults = [];
  let statusTimer = 0;

  const ui = {
    copy: async (text, what) => {
      try {
        await navigator.clipboard.writeText(text);
        say(`Copied ${what ?? text}`);
      } catch {
        say(`Select and copy: ${text}`);
      }
    },
    showCard: (tool) => {
      close();
      const card = document.getElementById(tool.id);
      if (!card) return;
      location.hash = tool.id;
      card.classList.remove('cp-flash');
      void card.offsetWidth; // so the animation runs again
      card.classList.add('cp-flash');
      card.addEventListener('animationend', () => card.classList.remove('cp-flash'), { once: true });
    },
    goTo: (id) => {
      close();
      location.hash = id;
    },
  };

  function initialDesign() {
    const asked = new URLSearchParams(location.search).get('palette');
    let saved = null;
    try {
      saved = localStorage.getItem(DESIGN_KEY);
    } catch {}
    const ok = (id) => DESIGNS.some((d) => d.id === id);
    return ok(asked) ? asked : ok(saved) ? saved : 'list';
  }

  function setDesign(next, { save = true } = {}) {
    if (!DESIGNS.some((d) => d.id === next)) return;
    const keep = options[active]?.tool ?? null;
    design = next;
    if (save) {
      try {
        localStorage.setItem(DESIGN_KEY, next);
      } catch {}
    }
    if (!dialog) return;
    dialog.dataset.design = next;
    for (const b of designButtons) b.setAttribute('aria-checked', String(b.dataset.design === next));
    render(keep);
  }

  function say(text, keep = 2600) {
    clearTimeout(statusTimer);
    status.textContent = text;
    status.classList.add('is-note');
    statusTimer = setTimeout(() => {
      status.classList.remove('is-note');
      showCount();
    }, keep);
  }

  function showCount() {
    if (!status || status.classList.contains('is-note')) return;
    if (step) status.textContent = `${options.length} ${options.length === 1 ? 'action' : 'actions'} for ${step.name}`;
    else if (!input.value.trim()) status.textContent = `${tools.length} tools`;
    else {
      const n = lastResults.length;
      status.textContent = n ? `${n} ${n === 1 ? 'tool matches' : 'tools match'}` : 'No tool matches';
    }
  }

  // ---- options and the selection ----

  function addOption(node, opt) {
    node.id = `cp-opt-${options.length}`;
    node.setAttribute('role', 'option');
    node.setAttribute('aria-selected', 'false');
    const i = options.length;
    options.push({ ...opt, el: node });
    node.addEventListener('mousemove', () => i !== active && select(i, false));
    node.addEventListener('click', (e) => {
      e.preventDefault();
      activate(i, e.metaKey || e.ctrlKey);
    });
    return node;
  }

  function select(i, scroll = true) {
    if (!options.length) {
      active = -1;
      input.removeAttribute('aria-activedescendant');
      onActive();
      return;
    }
    i = Math.max(0, Math.min(options.length - 1, i));
    if (options[active]) options[active].el.setAttribute('aria-selected', 'false');
    active = i;
    const { el: node } = options[i];
    node.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', node.id);
    if (scroll) node.scrollIntoView({ block: 'nearest' });
    onActive();
  }

  function activate(i, newTab = false) {
    const opt = options[i];
    if (!opt) return;
    const target = opt.action ?? opt.command ?? (opt.tool && { href: opt.tool.href });
    if (target.href) {
      if (newTab) window.open(target.href, '_blank', 'noopener');
      else {
        close();
        location.href = target.href;
      }
    } else if (target.run) {
      target.run();
      if (opt.command && !opt.command.stay) close();
      else if (opt.command) render(null, i);
    }
  }

  function enterStep(tool) {
    if (!tool) return;
    step = tool;
    input.value = '';
    render();
  }

  function leaveStep() {
    const tool = step;
    step = null;
    input.value = '';
    render(tool);
  }

  // ---- render ----

  function render(keepTool = null, keepIndex = null) {
    options = [];
    active = -1;
    list.replaceChildren();
    input.removeAttribute('aria-activedescendant');
    const q = input.value;

    stepChip.hidden = !step;
    if (step) {
      stepChip.replaceChildren(gem(step, 18), el('span', null, step.name), el('span', 'cp-step-sep', '›'));
      stepChip.setAttribute('aria-label', `Back from the actions of ${step.name}`);
      input.placeholder = `Search the actions of ${step.name}`;
    } else input.placeholder = 'Search the tools by name or by what they do';

    let first = 0;
    list.dataset.view = design === 'bench' && !step ? 'shelves' : 'rows';
    if (step) first = renderActions(q);
    else {
      lastResults = search(index, q);
      const commandIndex = pageCommands(ui).map((c) =>
        prepareItem(c, [{ key: 'name', text: c.title }, ...c.keywords.map((k) => ({ key: 'keyword', text: k }))]),
      );
      const commands = q.trim() ? search(commandIndex, q) : commandIndex.map((p) => ({ ...p, marks: new Map() }));
      first = DESIGN_RENDER[design](lastResults, commands, q.trim() !== '');
    }

    if (!options.length) {
      const empty = el('p', 'cp-empty');
      empty.append(
        `No tool matches “${q.trim()}”. Try a job, such as `,
        el('q', null, 'forms'),
        ', ',
        el('q', null, 'maps'),
        ' or ',
        el('q', null, 'offline'),
        '.',
      );
      list.append(empty);
    }

    let i = first;
    if (keepIndex !== null) i = keepIndex;
    else if (keepTool) {
      const found = options.findIndex((o) => o.tool === keepTool && !o.action);
      if (found >= 0) i = found;
    }
    select(i, false);
    options[active]?.el.scrollIntoView({ block: 'nearest' });
    showCount();
  }

  // The actions of the tool in `step`: the same list in each design.
  function renderActions(q) {
    const actions = toolActions(step, ui);
    const p = actions.map((a) =>
      prepareItem(a, [
        { key: 'name', text: a.label },
        { key: 'keyword', text: a.id },
      ]),
    );
    const found = q.trim() ? search(p, q) : p.map((r) => ({ ...r, marks: new Map() }));
    const group = el('div', 'cp-group cp-actions');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `Actions for ${step.name}`);
    if (design === 'bench') group.append(benchHead(step));
    for (const r of found) {
      const a = r.item;
      const row = el('div', 'cp-action');
      row.style.setProperty('--tint', `var(--${step.id})`);
      const title = marked(el('span', 'cp-action-title'), a.label, marksOf(r, 'name'));
      row.append(
        el('span', 'cp-action-glyph', a.id === 'install' ? '$' : a.id === 'card' ? '#' : '↗'),
        title,
        el('span', 'cp-action-hint', a.hint),
      );
      group.append(addOption(row, { tool: step, action: a }));
    }
    list.append(group);
    return 0;
  }

  // ---- the list design ----

  function toolRow(r, { compact = false } = {}) {
    const tool = r.item;
    const row = el('div', compact ? 'cp-row is-compact' : 'cp-row');
    row.style.setProperty('--tint', `var(--${tool.id})`);
    const main = el('span', 'cp-row-main');
    const head = el('span', 'cp-row-head');
    head.append(marked(el('span', 'cp-name'), tool.name, marksOf(r, 'name')));
    if (!compact && tool.group) head.append(el('span', 'cp-group-name', tool.group));
    if (!compact) for (const b of tool.badges.filter((b) => !/tag-anywhere/.test(b.cls))) head.append(el('span', 'cp-badge', b.text));
    main.append(head);

    const hit = r.provides?.[0];
    if (hit) main.append(providesLine(r, compact ? 1 : 2));
    else if (!compact) main.append(marked(el('span', 'cp-desc'), tool.description, marksOf(r, 'description')));
    else if (r.why === 'package' || r.why === 'description' || r.why === 'group') main.append(el('span', 'cp-why', whyText(r)));

    row.append(gem(tool, compact ? 22 : 28), main);
    if (!compact) {
      const keys = el('span', 'cp-row-keys');
      keys.setAttribute('aria-hidden', 'true');
      keys.append(el('span', null, 'Open'), kbd('↵'));
      row.append(keys);
    }
    return addOption(row, { tool });
  }

  function whyText(r) {
    const tool = r.item;
    if (r.why === 'package')
      return tool.packages.find((p, i) => r.marks.get(r.fields.findIndex((f) => f.text === p))?.length) ?? tool.packages[0];
    if (r.why === 'group') return tool.group;
    return 'Match in the text';
  }

  function providesLine(r, max) {
    const line = el('span', 'cp-provides');
    line.append(el('span', 'cp-provides-label', 'Provides'));
    for (const hit of r.provides.slice(0, max)) {
      const chip = marked(el('span', 'cp-chip is-hit'), hit.label, hit.ranges);
      line.append(chip);
      if (hit.alias) line.append(el('span', 'cp-alias', `for “${hit.alias}”`));
    }
    if (r.provides.length > max) line.append(el('span', 'cp-more', `+${r.provides.length - max}`));
    return line;
  }

  function groupBox(label) {
    const g = el('div', 'cp-group');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    const head = el('div', 'cp-group-head', label);
    head.setAttribute('aria-hidden', 'true');
    g.append(head);
    list.append(g);
    return g;
  }

  function commandRow(r) {
    const c = r.item;
    const row = el('div', 'cp-row cp-command');
    const glyph = el('span', 'cp-glyph', c.glyph ?? '›');
    glyph.setAttribute('aria-hidden', 'true');
    row.append(glyph, marked(el('span', 'cp-name'), c.title, marksOf(r, 'name')));
    return addOption(row, { command: c });
  }

  // A command goes first when it matches the query better than each tool ("dark", "install").
  const commandsFirst = (results, commands, searching) =>
    searching && commands.length > 0 && (!results.length || commands[0].score > results[0].score);

  function renderList(results, commands, searching, { compact = false } = {}) {
    const addCommands = () => {
      if (!commands.length) return;
      const g = groupBox('On this page');
      for (const r of commands) g.append(commandRow(r));
    };
    if (commandsFirst(results, commands, searching)) addCommands();
    if (searching) {
      if (results.length) {
        const g = groupBox(results.length === 1 ? 'Tool' : 'Tools');
        for (const r of results) g.append(toolRow(r, { compact }));
      }
    } else {
      for (const [kind, label] of Object.values(SECTIONS)) {
        const g = groupBox(label);
        for (const r of results.filter((x) => x.item.kind === kind)) g.append(toolRow(r, { compact }));
      }
    }
    if (!commandsFirst(results, commands, searching)) addCommands();
    return 0;
  }

  // ---- the preview design ----

  function renderPreview(results, commands, searching) {
    return renderList(results, commands, searching, { compact: true });
  }

  function fillPreview() {
    const opt = options[active];
    preview.replaceChildren();
    preview.style.removeProperty('--tint');
    if (!opt) return;
    if (opt.command) {
      const box = el('div', 'cp-pv-command');
      box.append(
        el('span', 'cp-pv-glyph', opt.command.glyph ?? '›'),
        el('p', 'cp-pv-title', opt.command.title),
        el('p', 'cp-pv-hint', opt.command.href ? 'Press Enter to open it.' : 'Press Enter to do it.'),
      );
      preview.append(box);
      return;
    }
    const tool = opt.tool;
    const r = lastResults.find((x) => x.item === tool);
    preview.style.setProperty('--tint', `var(--${tool.id})`);

    const top = el('div', 'cp-pv-top');
    const head = el('div', 'cp-pv-head');
    const title = el('h2', 'cp-pv-name');
    title.append(gem(tool, 28), marked(el('span'), tool.name, r ? marksOf(r, 'name') : []));
    head.append(title);
    const meta = el('p', 'cp-pv-meta');
    meta.append(el('span', null, tool.group ? `${tool.kindLabel} · ${tool.group}` : tool.kindLabel));
    for (const b of tool.badges) meta.append(el('span', 'cp-badge', b.text));
    head.append(meta, linkRow(tool, 'cp-pv-links'));
    top.append(head);
    if (tool.image) {
      const img = el('img', 'cp-pv-image');
      img.src = tool.image;
      img.alt = '';
      img.width = 800;
      img.height = 420;
      img.decoding = 'async';
      top.append(img);
    }
    preview.append(top);

    if (tool.provides.length) {
      const hits = new Map((r?.provides ?? []).map((h) => [h.entry, h]));
      const box = el('div', 'cp-pv-provides');
      box.append(el('p', 'cp-pv-label', hits.size ? `Provides · ${hits.size} ${hits.size === 1 ? 'match' : 'matches'}` : 'Provides'));
      const chips = el('ul', 'cp-chips');
      tool.provides.forEach(([label], entry) => {
        const hit = hits.get(entry);
        const chip = el('li', hit ? 'cp-chip is-hit' : 'cp-chip');
        marked(chip, label, hit?.ranges ?? []);
        if (hit?.alias) chip.title = `Matches “${hit.alias}”`;
        chips.append(chip);
      });
      box.append(chips);
      preview.append(box);
    }
    preview.append(marked(el('p', 'cp-pv-desc'), tool.description, r ? marksOf(r, 'description') : []));

    if (tool.install) {
      const cmd = el('div', 'cp-pv-install');
      const code = el('code', null);
      code.append(el('span', 'cp-dollar', '$ '), tool.install);
      const copy = el('button', 'cp-copy', 'Copy');
      copy.type = 'button';
      copy.tabIndex = -1;
      copy.addEventListener('click', () => ui.copy(tool.install));
      cmd.append(code, copy);
      preview.append(cmd);
    } else if (tool.note) preview.append(el('p', 'cp-pv-note', tool.note));
  }

  function linkRow(tool, cls) {
    const links = el('p', cls);
    const all = [{ label: 'Open', href: tool.href }, ...tool.links.filter((l) => l.href !== tool.href)];
    for (const l of all) {
      const a = el('a', l.label === 'Open' ? 'is-main' : null, l.label === 'Open' ? `Open ${tool.name}` : l.label);
      a.href = l.href;
      a.tabIndex = -1;
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey) return;
        close();
      });
      links.append(a);
    }
    return links;
  }

  // ---- the bench design ----

  function benchHead(tool) {
    const head = el('div', 'cp-bench-head');
    head.style.setProperty('--tint', `var(--${tool.id})`);
    const text = el('div');
    text.append(el('p', 'cp-bench-head-name', tool.name), el('p', 'cp-bench-head-desc', tool.description));
    head.append(gem(tool, 56), text);
    return head;
  }

  function renderBench(results, commands, searching) {
    const byTool = new Map(results.map((r, rank) => [r.item, { r, rank }]));
    let best = 0;
    for (const [kind, label] of Object.values(SECTIONS)) {
      const shelfTools = tools.filter((t) => t.kind === kind);
      const lit = shelfTools.filter((t) => byTool.has(t)).length;
      const shelf = el('div', 'cp-shelf');
      shelf.dataset.kind = kind;
      shelf.setAttribute('role', 'group');
      shelf.setAttribute('aria-label', label);
      const head = el('p', 'cp-shelf-label');
      head.setAttribute('aria-hidden', 'true');
      head.append(
        el('span', null, label),
        el('span', 'cp-shelf-count', searching ? `${lit} of ${shelfTools.length}` : String(shelfTools.length)),
      );
      const grid = el('div', 'cp-tiles');
      for (const tool of shelfTools) {
        const hit = byTool.get(tool);
        const tile = el('div', 'cp-tile');
        tile.style.setProperty('--tint', `var(--${tool.id})`);
        const name = el('span', 'cp-tile-name');
        if (hit) marked(name, tool.name, marksOf(hit.r, 'name'));
        else name.textContent = tool.name;
        tile.append(gem(tool, 44), name);
        if (hit && searching) {
          tile.classList.add('is-lit');
          if (hit.rank < 9) {
            const rank = el('span', 'cp-rank', String(hit.rank + 1));
            rank.setAttribute('aria-hidden', 'true');
            tile.append(rank);
          }
          const why = hit.r.provides[0];
          if (why) tile.append(marked(el('span', 'cp-tile-why'), why.label, why.ranges));
        }
        if (hit) {
          if (hit.rank === 0) best = options.length;
          grid.append(addOption(tile, { tool }));
        } else {
          tile.classList.add('is-dim');
          tile.setAttribute('aria-hidden', 'true');
          grid.append(tile);
        }
      }
      shelf.append(head, grid);
      list.append(shelf);
    }
    if (commands.length && searching) {
      const shelf = el('div', 'cp-shelf cp-shelf-commands');
      shelf.setAttribute('role', 'group');
      shelf.setAttribute('aria-label', 'On this page');
      const head = el('p', 'cp-shelf-label');
      head.setAttribute('aria-hidden', 'true');
      head.append(el('span', null, 'On this page'));
      const row = el('div', 'cp-pills');
      if (commandsFirst(results, commands, searching)) best = options.length;
      for (const r of commands) {
        const pill = el('div', 'cp-pill');
        pill.append(el('span', 'cp-glyph', r.item.glyph ?? '›'), marked(el('span'), r.item.title, marksOf(r, 'name')));
        row.append(addOption(pill, { command: r.item }));
      }
      shelf.append(head, row);
      list.append(shelf);
    }
    return best;
  }

  function fillDetail() {
    const opt = options[active];
    detail.replaceChildren();
    const panel = dialog.querySelector('.cp-box');
    if (!opt || step) {
      panel.style.setProperty('--glow', step ? `var(--${step.id})` : 'var(--accent-bench)');
      detail.hidden = true;
      return;
    }
    detail.hidden = false;
    if (opt.command) {
      panel.style.setProperty('--glow', 'var(--accent-bench)');
      detail.append(el('span', 'cp-glyph', opt.command.glyph ?? '›'), el('p', 'cp-detail-name', opt.command.title));
      return;
    }
    const tool = opt.tool;
    const r = lastResults.find((x) => x.item === tool);
    panel.style.setProperty('--glow', `var(--${tool.id})`);
    detail.style.setProperty('--tint', `var(--${tool.id})`);
    const text = el('div', 'cp-detail-text');
    const name = el('p', 'cp-detail-name');
    name.append(
      el('span', null, tool.name),
      el('span', 'cp-detail-group', tool.group ? `${tool.kindLabel} · ${tool.group}` : tool.kindLabel),
    );
    text.append(name);
    if (input.value.trim() && r?.provides.length) {
      const chips = el('p', 'cp-detail-chips');
      for (const hit of r.provides.slice(0, 3)) chips.append(marked(el('span', 'cp-chip is-hit'), hit.label, hit.ranges));
      text.append(chips);
    } else text.append(el('p', 'cp-detail-desc', tool.description));
    detail.append(gem(tool, 36), text, linkRow(tool, 'cp-detail-links'));
  }

  const DESIGN_RENDER = { list: renderList, preview: renderPreview, bench: renderBench };

  function onActive() {
    if (design === 'preview') fillPreview();
    if (design === 'bench') fillDetail();
    actionsButton.disabled = !!step || !options[active]?.tool;
  }

  // ---- keys ----

  /** The next option on the bench in a direction, by the place of the tiles on the screen. */
  function spatial(dx, dy) {
    const from = options[active]?.el.getBoundingClientRect();
    if (!from) return 0;
    const cx = from.left + from.width / 2;
    const cy = from.top + from.height / 2;
    let best = -1;
    let bestCost = Infinity;
    options.forEach((o, i) => {
      if (i === active) return;
      const r = o.el.getBoundingClientRect();
      const x = r.left + r.width / 2 - cx;
      const y = r.top + r.height / 2 - cy;
      const along = dx ? x * dx : y * dy;
      const across = dx ? Math.abs(y) : Math.abs(x);
      if (along <= 4) return;
      // Stay in the row (or the column) when possible.
      const cost = dx ? (across > from.height / 2 ? 10000 + across * 4 : 0) + along : along + across * 2;
      if (cost < bestCost) [bestCost, best] = [cost, i];
    });
    return best >= 0 ? best : active;
  }

  function onKey(e) {
    const bench = design === 'bench' && !step;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (step) leaveStep();
      else if (input.value) {
        input.value = '';
        render();
      } else close();
      return;
    }
    if (e.target !== input) return;
    const down = e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n');
    const up = e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p');
    if (down || up) {
      e.preventDefault();
      if (bench) select(spatial(0, down ? 1 : -1));
      else select(active + (down ? 1 : -1));
    } else if (bench && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
      e.preventDefault();
      select(spatial(e.key === 'ArrowRight' ? 1 : -1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      activate(active, e.metaKey || e.ctrlKey);
    } else if (e.key === 'Tab' && !e.shiftKey && !step && options[active]?.tool) {
      e.preventDefault();
      enterStep(options[active].tool);
    } else if (step && ((e.key === 'Backspace' && !input.value) || (e.key === 'Tab' && e.shiftKey))) {
      e.preventDefault();
      leaveStep();
    } else if (e.key === 'Home' && e.ctrlKey) select(0);
    else if (e.key === 'End' && e.ctrlKey) select(options.length - 1);
  }

  // ---- build, open, close ----

  function build() {
    dialog = el('dialog', 'cp');
    dialog.dataset.design = design;
    dialog.setAttribute('aria-label', 'Search the Workbench tools');
    const box = el('div', 'cp-box');

    const bar = el('div', 'cp-bar');
    stepChip = el('button', 'cp-step');
    stepChip.type = 'button';
    stepChip.hidden = true;
    stepChip.addEventListener('click', () => {
      leaveStep();
      input.focus();
    });
    input = el('input', 'cp-input');
    Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false });
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-label', 'Search the Workbench tools');
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-controls', 'cp-list');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('autocapitalize', 'off');
    input.setAttribute('enterkeyhint', 'go');
    const esc = el('button', 'cp-esc', 'esc');
    esc.type = 'button';
    esc.setAttribute('aria-label', 'Esc: close the search');
    esc.addEventListener('click', close);
    bar.append(icon(SEARCH_PATH, 'cp-icon cp-search-icon'), stepChip, input, esc);

    const body = el('div', 'cp-body');
    list = el('div', 'cp-list');
    list.id = 'cp-list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Tools and commands');
    preview = el('aside', 'cp-preview');
    preview.setAttribute('aria-label', 'The selected tool');
    detail = el('div', 'cp-detail');
    detail.hidden = true;
    const scroller = el('div', 'cp-scroll');
    scroller.append(list);
    body.append(scroller, preview);

    const foot = el('div', 'cp-foot');
    const designs = el('div', 'cp-designs');
    designs.setAttribute('role', 'radiogroup');
    designs.setAttribute('aria-label', 'Design of the palette');
    designs.append(el('span', 'cp-designs-label', 'Design'));
    designButtons = DESIGNS.map((d) => {
      const b = el('button', 'cp-design', d.label);
      b.type = 'button';
      b.dataset.design = d.id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(d.id === design));
      b.addEventListener('click', () => {
        setDesign(d.id);
        input.focus();
      });
      designs.append(b);
      return b;
    });
    status = el('span', 'cp-status');
    status.setAttribute('aria-live', 'polite');
    const keys = el('span', 'cp-keys');
    keys.setAttribute('aria-hidden', 'true');
    keys.append(kbd('↑'), kbd('↓'), el('span', null, 'Move'), kbd('↵'), el('span', null, 'Open'));
    actionsButton = el('button', 'cp-actions-key');
    actionsButton.type = 'button';
    actionsButton.append(kbd('Tab'), el('span', null, 'Actions'));
    actionsButton.title = 'Show the actions of the selected tool';
    actionsButton.addEventListener('click', () => {
      enterStep(options[active]?.tool);
      input.focus();
    });
    foot.append(designs, status, keys, actionsButton);

    box.append(bar, body, detail, foot);
    dialog.append(box);
    document.body.append(dialog);

    input.addEventListener('input', () => render());
    dialog.addEventListener('keydown', onKey);
    // A close request that is not Esc (for example the back gesture on Android) closes the palette.
    dialog.addEventListener('cancel', () => {});
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('cp-lock');
      step = null;
      trigger?.focus({ preventScroll: true });
    });
    // A click on the backdrop closes the palette.
    dialog.addEventListener('mousedown', (e) => {
      if (e.target === dialog) close();
    });
    // The theme can change while the palette is open: the label of the command changes with it.
    new MutationObserver(() => dialog.open && !step && render(options[active]?.tool ?? null, active)).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme-active'],
    });
  }

  function open(text) {
    if (!dialog) build();
    if (dialog.open) return input.focus();
    step = null;
    if (typeof text === 'string') input.value = text;
    document.documentElement.classList.add('cp-lock');
    dialog.showModal();
    input.focus();
    input.select();
    render();
  }

  function close() {
    if (dialog?.open) dialog.close();
  }

  const toggle = () => (dialog?.open ? close() : open());

  return {
    open,
    close,
    toggle,
    setDesign,
    get design() {
      return design;
    },
    get dialog() {
      return dialog;
    },
    search: (q) => search(index, q).map((r) => ({ id: r.item.id, name: r.item.name, provides: r.provides.map((p) => p.label) })),
    tools,
  };
}
