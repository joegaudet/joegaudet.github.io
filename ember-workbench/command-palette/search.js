// The search of the command palette. It has no DOM, so Node can test it
// (_tests/command-palette.test.mjs).
//
// An item has fields: its name, what it provides (a label and its aliases), its packages, its
// group and its text. A query matches an item when each word of the query matches a field of the
// item. "real time", "real-time" and "realtime" are the same query: the match ignores case,
// accents, spaces and punctuation.

// The points of a match, by its quality: 1 inside a word, 2 at the start of a word, 3 at the start
// of the field, 4 the whole field.
const POINTS = [0, 25, 60, 80, 100];
const FUZZY = 15;

// The weight of each kind of field. A label that the reader sees beats an alias that is hidden.
// A host of a tool (its works-on file) beats each text match: a tool with a Rails package is a
// better answer to "rails" than a tool that only says "Rails" in its text.
export const WEIGHT = {
  host: 11,
  hostAlias: 10,
  name: 10,
  label: 9,
  alias: 7,
  id: 5,
  group: 5,
  package: 4,
  kind: 3,
  keyword: 6,
  description: 2,
};

/** The letters and digits of `text`, in lowercase, with the index of each one in `text`. */
export function prepare(text) {
  const chars = [];
  const map = [];
  const starts = new Set();
  let prev = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const folded = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const camel = i > 0 && ch !== ch.toLowerCase() && /[a-z]/.test(text[i - 1]);
    let alnum = false;
    for (const f of folded) {
      if (!/[a-z0-9]/.test(f)) continue;
      if (!alnum && (!prev || camel)) starts.add(chars.length);
      chars.push(f);
      map.push(i);
      alnum = true;
    }
    prev = alnum;
  }
  return { text, c: chars.join(''), map, starts };
}

/** The words of a query, each as letters and digits only. */
export function tokenize(query) {
  return String(query ?? '')
    .split(/\s+/)
    .map((word) => prepare(word).c)
    .filter(Boolean);
}

/** The best place of `token` in a prepared field: its quality and its range in the field text. */
export function matchField(field, token) {
  if (!token || !field.c) return null;
  let best = -1;
  let quality = 0;
  for (let at = field.c.indexOf(token); at !== -1; at = field.c.indexOf(token, at + 1)) {
    const q = field.c.length === token.length ? 4 : at === 0 ? 3 : field.starts.has(at) ? 2 : 1;
    // A match inside a word stays in that word: "ssr" is not in "business rules".
    if (q === 1 && crosses(field, at, token.length)) continue;
    if (q > quality) {
      quality = q;
      best = at;
      if (q >= 3) break;
    }
  }
  if (best < 0) return null;
  // A short word inside another word is noise: "ma" is not a match for "format".
  if (quality === 1 && token.length < 3) return null;
  return { quality, range: [field.map[best], field.map[best + token.length - 1] + 1] };
}

const crosses = (field, at, length) => {
  for (let k = at + 1; k < at + length; k++) if (field.starts.has(k)) return true;
  return false;
};

/** The letters of `token` in order in the field, from its first letter: "dvtl" is in "Dovetail". */
export function fuzzyField(field, token) {
  if (token.length < 2 || field.c[0] !== token[0]) return null;
  const ranges = [];
  let j = 0;
  for (let i = 0; i < field.c.length && j < token.length; i++) {
    if (field.c[i] !== token[j]) continue;
    ranges.push([field.map[i], field.map[i] + 1]);
    j++;
  }
  return j === token.length ? ranges : null;
}

/** Joins ranges that touch or overlap. */
export function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** The text in parts: [text, marked]. The marked parts are the ranges. */
export function segments(text, ranges = []) {
  const parts = [];
  let at = 0;
  for (const [s, e] of mergeRanges(ranges)) {
    if (s > at) parts.push([text.slice(at, s), false]);
    parts.push([text.slice(s, e), true]);
    at = e;
  }
  if (at < text.length) parts.push([text.slice(at), false]);
  return parts;
}

/**
 * The hosts of a tool, from works-on.js (ember-workbench/works-on/collect.mjs): one record for each
 * entry of its works-on file, with the name and the aliases of the host.
 */
export function hostsOf(id, hosts, tools) {
  const tool = tools[id];
  if (!tool) return [];
  return tool.entries.map((e) => ({
    id: e.host,
    name: hosts[e.host].name,
    aliases: hosts[e.host].aliases,
    package: e.package,
    version: e.version,
    site: tool.site,
  }));
}

/**
 * The fields of a tool. `tool` has `name`, `id`, `group`, `kind`, `description`, `packages`,
 * `provides` (from terms.js: each entry is [label, ...aliases]) and `hosts` (from hostsOf). Each
 * host is an entry after the entries of `provides`, with the label "Rails · scribe-rails".
 */
export function toolFields(tool) {
  const fields = [{ key: 'name', text: tool.name }];
  if (tool.id && tool.id !== tool.name) fields.push({ key: 'id', text: tool.id });
  (tool.provides ?? []).forEach(([label, ...aliases], entry) => {
    // The first entries are the main jobs of the tool, so they weigh a little more.
    const decay = 1 - Math.min(entry, 10) * 0.02;
    fields.push({ key: 'label', text: label, entry, decay });
    for (const alias of aliases) fields.push({ key: 'alias', text: alias, entry, decay });
  });
  (tool.hosts ?? []).forEach((host, i) => {
    const entry = (tool.provides ?? []).length + i;
    fields.push({ key: 'label', text: hostLabel(host), entry });
    fields.push({ key: 'host', text: host.name, entry });
    for (const alias of [host.id, ...host.aliases]) fields.push({ key: 'hostAlias', text: alias, entry });
  });
  for (const pkg of tool.packages ?? []) fields.push({ key: 'package', text: pkg });
  if (tool.group) fields.push({ key: 'group', text: tool.group });
  if (tool.kindLabel) fields.push({ key: 'kind', text: tool.kindLabel });
  if (tool.description) fields.push({ key: 'description', text: tool.description });
  return fields;
}

/** The label of a host of a tool: "Rails · scribe-rails". */
export const hostLabel = (host) => `${host.name} · ${host.package}`;

// The fields that show as the label of an entry of `provides`.
const LABEL_KEYS = new Set(['alias', 'host', 'hostAlias']);

/**
 * An item to search: `fields` is a list of { key, text, entry?, decay? }. With `fuzzy: false`, a
 * word must be in a field: the letters of a word in order ("dvtl") do not match. The sections of a
 * page use it, because their titles are many and long.
 */
export function prepareItem(item, fields, { fuzzy = true } = {}) {
  return {
    item,
    fuzzy,
    fields: fields.map((f) => ({ ...f, weight: WEIGHT[f.key] ?? 1, decay: f.decay ?? 1, p: prepare(f.text) })),
  };
}

/**
 * Searches the prepared items. Each result has the item, a score, the marked ranges of each field
 * (`marks`, by the index of the field), the entries of `provides` that match (`provides`, best
 * first) and the key of the field that gave the most points (`why`).
 */
export function search(index, query) {
  const tokens = tokenize(query);
  if (!tokens.length) return index.map((p, order) => ({ ...p, order, score: 0, marks: new Map(), provides: [], why: null }));
  const phrase = tokens.length > 1 ? tokens.join('') : null;
  const results = [];

  index.forEach((p, order) => {
    const marks = new Map();
    const fieldPoints = new Map();
    const mark = (i, ranges, pts) => {
      marks.set(i, [...(marks.get(i) ?? []), ...ranges]);
      fieldPoints.set(i, Math.max(fieldPoints.get(i) ?? 0, pts));
    };

    // The whole query as one word: "real time" finds "Real-time sync".
    let phrasePoints = 0;
    if (phrase) {
      p.fields.forEach((f, i) => {
        const m = matchField(f.p, phrase);
        if (!m) return;
        const pts = POINTS[m.quality] * f.weight * f.decay * tokens.length * 1.1;
        mark(i, [m.range], pts);
        phrasePoints = Math.max(phrasePoints, pts);
      });
    }

    let total = 0;
    let each = true;
    for (const token of tokens) {
      let best = 0;
      p.fields.forEach((f, i) => {
        const m = matchField(f.p, token);
        if (!m) return;
        const pts = POINTS[m.quality] * f.weight * f.decay;
        mark(i, [m.range], pts);
        best = Math.max(best, pts);
      });
      if (!best && p.fuzzy !== false) {
        const name = p.fields.findIndex((f) => f.key === 'name');
        const ranges = name >= 0 ? fuzzyField(p.fields[name].p, token) : null;
        if (ranges) {
          best = FUZZY * p.fields[name].weight;
          mark(name, ranges, best);
        }
      }
      if (!best) {
        each = false;
        break;
      }
      total += best;
    }
    if (!each && !phrasePoints) return;
    const score = Math.max(each ? total : 0, phrasePoints);

    // The entries of `provides` that match, with the ranges of the label, or the alias that matched.
    const entries = new Map();
    for (const [i, pts] of fieldPoints) {
      const f = p.fields[i];
      if (f.entry === undefined) continue;
      const e = entries.get(f.entry) ?? { entry: f.entry, label: null, ranges: [], alias: null, points: 0 };
      if (f.key === 'label') {
        e.label = f.text;
        e.ranges = mergeRanges([...e.ranges, ...marks.get(i)]);
      } else if (f.key === 'host') {
        // The label of a host starts with the name of the host, so the marks are the same.
        e.ranges = mergeRanges([...e.ranges, ...marks.get(i)]);
      } else if (!e.alias) e.alias = f.text;
      e.points = Math.max(e.points, pts);
      entries.set(f.entry, e);
    }
    const provides = [...entries.values()]
      // The alias shows only when the label has no match of its own.
      .map((e) => ({
        ...e,
        alias: e.ranges.length ? null : e.alias,
        label: e.label ?? p.fields.find((f) => f.key === 'label' && f.entry === e.entry).text,
      }))
      .sort((a, b) => b.points - a.points || a.entry - b.entry);

    let why = null;
    let top = -1;
    for (const [i, pts] of fieldPoints) if (pts > top) [top, why] = [pts, LABEL_KEYS.has(p.fields[i].key) ? 'label' : p.fields[i].key];

    for (const [i, ranges] of marks) marks.set(i, mergeRanges(ranges));
    results.push({ ...p, order, score, marks, provides, why });
  });

  return results.sort((a, b) => b.score - a.score || a.order - b.order);
}

/** The marked ranges of the first field with this key, for a result. */
export function marksOf(result, key) {
  const i = result.fields.findIndex((f) => f.key === key);
  return i >= 0 ? (result.marks.get(i) ?? []) : [];
}

/**
 * A part of a long text, about `width` characters, around its first marked range. The ranges move
 * to the part. "…" shows where the part cuts the text.
 */
export function snippet(text, ranges = [], width = 160) {
  const merged = mergeRanges(ranges);
  if (text.length <= width) return { text, ranges: merged };
  const first = merged[0];
  let start = 0;
  if (first && first[1] > width - 24) {
    start = Math.max(0, first[0] - Math.floor(width / 3));
    const space = text.indexOf(' ', start);
    if (space >= 0 && space < first[0]) start = space + 1;
  }
  let end = Math.min(text.length, start + width);
  const space = text.lastIndexOf(' ', end);
  if (end < text.length && space > start + width / 2 && (!first || space >= first[1])) end = space;
  const pre = start > 0 ? '…' : '';
  const shift = pre.length - start;
  return {
    text: pre + text.slice(start, end).trimEnd() + (end < text.length ? '…' : ''),
    ranges: merged.filter(([s, e]) => e > start && s < end).map(([s, e]) => [Math.max(s, start) + shift, Math.min(e, end) + shift]),
  };
}

/**
 * The host rows of a query: each host of works-on.js whose name, id or alias matches each word of
 * the query, with the tools that have a package for it, in the order of the page. At most `max`
 * rows. A query of one letter gives none.
 */
export function hostResults(query, hosts, tools, { max = 3 } = {}) {
  const tokens = tokenize(query);
  if (tokens.join('').length < 2) return [];
  const index = Object.entries(hosts).map(([id, h]) =>
    prepareItem({ id, name: h.name }, [
      { key: 'name', text: h.name },
      { key: 'alias', text: id },
      ...h.aliases.map((a) => ({ key: 'alias', text: a })),
    ], { fuzzy: false }),
  );
  return search(index, query)
    // Each word starts a word of the host, or better: "rails" is not a host of "guardrails".
    .filter((r) => r.score / tokens.length >= POINTS[2] * WEIGHT.alias)
    .map((r) => ({
      ...r,
      id: r.item.id,
      name: r.item.name,
      tools: Object.keys(tools).filter((t) => tools[t].entries.some((e) => e.host === r.item.id)),
    }))
    .filter((r) => r.tools.length)
    .slice(0, max);
}
