// Starts the command palette of the Workbench page. This file is small: it connects the search
// button of the bar and the keys, and it loads palette.js and palette.css when the browser is idle
// or on the first open.
//
// - The search button, Cmd+K (Ctrl+K) and "/" open the palette. Esc clears the query, then
//   closes it.
// - ?q=realtime opens the palette with a query, so a search can have a link.
// - ?palette=list, preview or bench chooses the design. The footer of the palette changes it too.
const here = new URL('.', import.meta.url);
let loading = null;
let palette = null;

function load() {
  if (!loading) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('palette.css', here).href;
    const ready = new Promise((resolve) => {
      css.onload = css.onerror = resolve;
    });
    document.head.append(css);
    loading = Promise.all([import('./palette.js'), ready]).then(([mod]) => {
      palette = mod.createPalette({ trigger: document.querySelector('.cp-trigger') });
      window.WorkbenchPalette = palette;
      return palette;
    });
  }
  return loading;
}

const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

function start() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const trigger = document.querySelector('.cp-trigger');
  if (trigger) {
    trigger.setAttribute('aria-keyshortcuts', mac ? 'Meta+K /' : 'Control+K /');
    const key = trigger.querySelector('.cp-trigger-key');
    if (key) key.dataset.key = mac ? '⌘K' : 'Ctrl K';
    trigger.addEventListener('click', () => load().then((p) => p.open()));
    trigger.addEventListener('pointerenter', load, { once: true });
    trigger.addEventListener('focus', load, { once: true });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      load().then((p) => p.toggle());
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !palette?.dialog?.open) {
      e.preventDefault();
      load().then((p) => p.open());
    }
  });

  const q = new URLSearchParams(location.search).get('q');
  if (q) load().then((p) => p.open(q));
  else if ('requestIdleCallback' in window) requestIdleCallback(() => load(), { timeout: 4000 });
  else setTimeout(load, 2000);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
