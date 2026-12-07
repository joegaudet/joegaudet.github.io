// Measures the live Workbench sites (BRAND.md section 9): the fonts, the h1 size, the code font and
// the code block of the landing page and of a guide page with code, in light and in dark. It also
// takes the screenshots at 1280 × 800 and 390 × 844, and writes the text of each page for
// `skillsaw prose check`.
//
//   cd _tests && node measure-sites.mjs <out dir> [slug,slug]
import { chromium } from "playwright";
import { SITES } from "../ember-workbench/workbench-sites.js";
import { writeFileSync, mkdirSync } from "node:fs";
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const ALL = ["", ...SITES.map((s) => s.slug)];
const slugs = process.argv[3] ? process.argv[3].split(",") : ALL;
const base = "https://ember-workbench.dev/";
const probe = () => {
  const cs = (s) => {
    const e = document.querySelector(s);
    return e ? getComputedStyle(e) : null;
  };
  const fam = (s) =>
    cs(s)?.fontFamily.split(",")[0].replace(/["']/g, "").trim() ?? "-";
  const pre = document.querySelector("pre");
  const hl = document.querySelector("pre.shiki, .shiki")
    ? "shiki"
    : document.querySelector('pre span[style*="color"], pre span[class]')
      ? "spans"
      : pre
        ? "plain"
        : "no-pre";
  return {
    body: fam("body"),
    h1: fam("h1"),
    h1px: cs("h1")?.fontSize ?? "-",
    h2px: cs("main h2, h2")?.fontSize ?? "-",
    bodypx: cs("main p, p")?.fontSize ?? "-",
    lh: cs("main p, p")?.lineHeight ?? "-",
    code: fam("pre code, pre, code"),
    codepx: cs("pre code, pre")?.fontSize ?? "-",
    pre: pre ? getComputedStyle(pre).backgroundColor : "-",
    hl,
    text: document.querySelector("main")?.innerText ?? document.body.innerText,
  };
};
const guideLink = () =>
  [...document.querySelectorAll("header a, nav a")]
    .map((a) => a.href)
    .find((h) => /guide|docs/i.test(h) && !/github\.com/.test(h)) || null;
const codePage = async (p, start) => {
  await p.goto(start, { waitUntil: "networkidle", timeout: 30000 });
  await p.waitForTimeout(500);
  if (await p.$("main pre, article pre, pre")) return p.url();
  const origin = new URL(start);
  const links = await p.$$eval("a", (as) => as.map((a) => a.href));
  const cand = [
    ...new Set(
      links.filter((h) => {
        try {
          const u = new URL(h);
          return (
            u.host === origin.host &&
            u.pathname.startsWith(origin.pathname.replace(/[^/]*$/, "")) &&
            !u.hash &&
            u.href !== start
          );
        } catch {
          return false;
        }
      }),
    ),
  ].slice(0, 25);
  for (const h of cand) {
    try {
      await p.goto(h, { waitUntil: "networkidle", timeout: 20000 });
      await p.waitForTimeout(300);
      if (await p.$("pre")) return p.url();
    } catch {}
  }
  return start;
};
const b = await chromium.launch();
const rows = [];
for (const slug of slugs) {
  const name = slug || "hub";
  const url = base + slug + (slug ? "/" : "");
  const row = { slug: name };
  try {
    const p = await b.newPage({
      viewport: { width: 1280, height: 800 },
      colorScheme: "light",
    });
    await p.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    const g = await p.evaluate(guideLink);
    row.guideUrl = g ? await codePage(p, g) : null;
    await p.close();
    for (const scheme of ["light", "dark"])
      for (const [w, h] of [
        [1280, 800],
        [390, 844],
      ]) {
        const q = await b.newPage({
          viewport: { width: w, height: h },
          colorScheme: scheme,
        });
        for (const [kind, u] of [
          ["landing", url],
          ["guide", row.guideUrl],
        ]) {
          if (!u) continue;
          await q.goto(u, { waitUntil: "networkidle", timeout: 30000 });
          await q.waitForTimeout(400);
          if (w === 1280) {
            const m = await q.evaluate(probe);
            if (kind === "guide" && m.pre !== "-")
              await q
                .$eval("pre", (e) => e.scrollIntoView({ block: "center" }))
                .catch(() => {});
            row[`${kind}_${scheme}`] = { ...m, text: undefined };
            if (scheme === "light")
              writeFileSync(`${out}/${name}-${kind}.md`, m.text);
          }
          await q.screenshot({
            path: `${out}/${name}-${kind}-${scheme}-${w}.png`,
          });
        }
        await q.close();
      }
  } catch (e) {
    row.err = String(e).slice(0, 120);
  }
  rows.push(row);
  console.log(name, row.err || `guide=${row.guideUrl}`);
}
await b.close();
writeFileSync(`${out}/matrix.json`, JSON.stringify(rows, null, 1));
