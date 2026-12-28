// Puts the live demos in the pages of the Workbench, and opens a demo or a picture at a large size.
//
// The middleware adds this file to each HTML page, as it adds the command palette. The page keeps its
// drawing or its picture. demos/manifest.json says which one a demo takes the place of. The demo loads
// in a frame over it, and it shows when it says that it is ready. So with no script, with no network,
// or when a demo fails, the page has its drawing. BRAND.md, section 4, has the rules.
//
// The frame is in a <dialog>. Expand opens the same dialog as a modal: the frame does not move in the
// document, so the demo keeps its state.
const HUB = new URL('../', import.meta.url).href;
const PHONE = globalThis.matchMedia?.('(max-width: 760px)');
/** The most demos that run at the same time. The first one that is out of view stops. */
const LIVE = 4;
const ICON = {
  open: 'M14 3h7v7h-2V6.4l-5.3 5.3-1.4-1.4L17.6 5H14V3ZM3 14h2v3.6l5.3-5.3 1.4 1.4L6.4 19H10v2H3v-7Z',
  close: 'm6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5Z',
  reset: 'M12 5a7 7 0 1 1-6.7 9h2.1A5 5 0 1 0 12 7a5 5 0 0 0-3.5 1.5L11 11H4V4l3.1 3.1A7 7 0 0 1 12 5Z',
};

function button(name, label, onClick) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `wbd-button wbd-${name}`;
  el.setAttribute('aria-label', label);
  el.title = label;
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;
  el.addEventListener('click', onClick);
  return el;
}

/** Opens a dialog of the page as a modal, and keeps the page behind it in its place. */
function modal(dialog, onClose) {
  dialog.close();
  // The page keeps its width when its scrollbar goes, or the drawing changes its size.
  const { style } = document.documentElement;
  style.scrollbarGutter = innerWidth > document.documentElement.clientWidth ? 'stable' : '';
  dialog.showModal();
  document.documentElement.classList.add('wbd-locked');
  // The event of the close() above comes later, when the dialog is open again. It is not the end.
  const end = () => {
    if (dialog.open) return;
    dialog.removeEventListener('close', end);
    document.documentElement.classList.remove('wbd-locked');
    onClose?.();
  };
  dialog.addEventListener('close', end);
}

/** The CSS zoom that an element gets from the boxes around it. The large view must not have it. */
function zoomOf(element) {
  let zoom = 1;
  for (let el = element; el; el = el.parentElement) zoom *= parseFloat(getComputedStyle(el).zoom) || 1;
  return zoom;
}

const entryWidth = (entry) => Number(entry.width) || 0;

const demos = new Set();
let queue = Promise.resolve();

class Demo {
  constructor(entry, target) {
    this.entry = entry;
    this.target = target;
    this.stage = target.closest('.stage, .desk');
    // A drawing has role="img", on its stage or around it, which hides the demo from a screen reader.
    this.image = target.parentElement.closest('[role="img"]');
    const dialog = document.createElement('dialog');
    dialog.className = 'wbd';
    dialog.setAttribute('aria-label', entry.title);
    dialog.dataset.demo = entry.name;
    this.dialog = dialog;
    this.bar = document.createElement('div');
    this.bar.className = 'wbd-bar';
    this.resetButton = button('reset', 'Start the demo again', () => this.reset());
    this.resetButton.hidden = true;
    this.openButton = button('open', `Open at the full size: ${entry.title}`, () => this.expand());
    this.closeButton = button('close', 'Close', () => dialog.close());
    this.bar.append(this.resetButton, this.openButton, this.closeButton);
    this.openButton.insertAdjacentHTML('beforeend', '<span class="wbd-text">Try the demo</span>');
    // The parent of the target must be the box that the dialog has its place in.
    const parent = target.parentElement;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    target.after(dialog);
    // Not show(): it moves the focus into the dialog, and the page scrolls to it.
    dialog.open = true;
    // A click on a picture or a drawing that is not live yet opens the demo. On a phone that is a tap.
    // A picture can be in a link (Joinery's go to the guide): the demo must not follow it. The text of
    // the link still does.
    target.addEventListener('click', (event) => {
      event.preventDefault();
      this.expand();
    });
    dialog.addEventListener('click', (event) => {
      event.preventDefault();
      if (event.target !== dialog) return;
      // A click on the backdrop closes the large view. A click on a small demo opens it.
      if (dialog.matches(':modal')) dialog.close();
      else if (dialog.matches('.wbd-small')) this.expand();
    });
    this.place();
    const sizes = new ResizeObserver(() => this.place());
    sizes.observe(target);
    sizes.observe(dialog);
  }

  /** The dialog has the box of the drawing, in the units of the drawing (it can have a CSS zoom). */
  place() {
    const { target, dialog } = this;
    dialog.style.setProperty('--wbd-undo', 1 / zoomOf(dialog.parentElement));
    if (dialog.matches(':modal')) return this.fill();
    // A demo with a "width" keeps the layout of that width in a small picture, as the picture does.
    const scale = Math.min(1, target.offsetWidth / (entryWidth(this.entry) || target.offsetWidth));
    dialog.style.setProperty('--wbd-scale', scale);
    // In a small picture the parts are too small to use, so a click opens the demo.
    dialog.classList.toggle('wbd-small', scale < 0.75);
    // On a phone the window cuts the drawing at the two sides, so the buttons go to the stage.
    const home = (PHONE.matches && this.stage) || dialog;
    if (this.bar.parentElement !== home) home.append(this.bar);
    this.bar.classList.toggle('wbd-docked', home !== dialog);
    const zoom = parseFloat(getComputedStyle(target).zoom) || 1;
    for (const [name, value] of Object.entries({
      left: target.offsetLeft,
      top: target.offsetTop,
      width: target.offsetWidth,
      height: target.offsetHeight,
      zoom,
      'border-radius': getComputedStyle(target).borderRadius,
    }))
      dialog.style.setProperty(
        `--wbd-${name}`,
        typeof value === 'number' && name !== 'zoom' ? `${value}px` : value,
      );
  }

  /** The large view makes the demo larger, not only its empty space. A phone keeps the size of the text. */
  fill() {
    const { dialog, target } = this;
    const width = Math.max(entryWidth(this.entry), target.offsetWidth, 900);
    const height = entryWidth(this.entry) ? 0 : target.offsetHeight;
    const scale = Math.min(dialog.clientWidth / width, height ? dialog.clientHeight / height : Infinity, 1.5);
    dialog.style.setProperty('--wbd-full', Math.max(1, scale));
  }

  load() {
    this.ready ??= new Promise((resolve) => {
      this.done = resolve;
      const frame = document.createElement('iframe');
      frame.title = this.entry.title;
      frame.src = `${HUB}demos/${this.entry.name}/`;
      this.frame = frame;
      this.dialog.append(frame);
      // A demo that does not start must not stop the ones after it.
      setTimeout(resolve, 15000);
    });
    return this.ready;
  }

  message(type) {
    if (type === 'ready') {
      this.done();
      this.dialog.classList.add('wbd-live');
      this.stage?.classList.add('wbd-has-live');
      this.image?.setAttribute('role', 'group');
      this.target.inert = true;
      // The edge of a light picture must not show below the frame. A drawing keeps its shadow.
      if (this.target.matches('img')) this.target.style.visibility = 'hidden';
      if (this.full) this.send({ wb: 'full', on: true });
      trim(this);
    }
    if (type === 'failed') this.done();
    if (type === 'used') {
      this.used = true;
      this.resetButton.hidden = false;
      this.stage?.classList.add('wbd-used');
      // On the Workbench page a tag can have a light on one part. The rest is dark, so turn it off.
      if (this.stage?.matches('.desk')) document.querySelector('[data-desk-clear]:not([hidden])')?.click();
    }
    if (type === 'close' && this.dialog.matches(':modal')) this.dialog.close();
  }

  send(message) {
    this.frame?.contentWindow?.postMessage(message, HUB);
  }

  reset() {
    this.send({ wb: 'reset' });
    this.used = false;
    this.resetButton.hidden = true;
    this.stage?.classList.remove('wbd-used');
    this.openButton.focus({ preventScroll: true });
  }

  expand() {
    this.full = true;
    this.bar.classList.remove('wbd-docked');
    this.dialog.prepend(this.bar);
    void this.load();
    modal(this.dialog, () => {
      this.full = false;
      this.send({ wb: 'full', on: false });
      this.dialog.open = true;
      this.place();
      this.openButton.focus({ preventScroll: true });
    });
    this.place();
    this.send({ wb: 'full', on: true });
  }

  stop() {
    this.frame.remove();
    this.frame = this.ready = undefined;
    this.dialog.classList.remove('wbd-live');
    this.stage?.classList.remove('wbd-has-live');
    this.image?.setAttribute('role', 'img');
    this.target.inert = false;
    this.target.style.visibility = '';
  }
}

/** Stops the demos that are out of view and that nobody used, when too many run. */
function trim(latest) {
  const running = [...demos].filter((demo) => demo.frame && demo !== latest);
  for (const demo of running) {
    if ([...demos].filter((d) => d.frame).length <= LIVE) return;
    if (!demo.visible && !demo.used && !demo.full) demo.stop();
  }
}

const near =
  globalThis.IntersectionObserver &&
  new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const demo = [...demos].find((d) => d.target === target);
        demo.visible = isIntersecting;
        // On a phone, and to save data, a demo loads when the reader opens it.
        if (!isIntersecting || PHONE.matches || navigator.connection?.saveData) continue;
        queue = queue.then(() => demo.visible && demo.load());
      }
    },
    { rootMargin: '200px 0px' },
  );

globalThis.window?.addEventListener('message', (event) => {
  for (const demo of demos)
    if (demo.frame && event.source === demo.frame.contentWindow) demo.message(event.data?.wb);
});

/**
 * A picture that links to a page of this site opens the page itself in the large view: the picture is
 * a screenshot of that page (Skillsaw). Ctrl, Cmd or the middle button opens a tab, as for each link.
 */
function openPage(link, img) {
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.pathname === location.pathname) return;
  if (!/(\/|\.html)$/.test(url.pathname) || !link.matches('.pic a, a.shot')) return;
  img.dataset.wbd = 'page';
  link.addEventListener('click', (event) => {
    if (isNewTab(event)) return;
    event.preventDefault();
    const dialog = document.createElement('dialog');
    dialog.className = 'wbd wbd-live';
    dialog.setAttribute('aria-label', img.alt || link.textContent.trim());
    const frame = document.createElement('iframe');
    frame.src = url.href;
    frame.title = img.alt || 'The page';
    // The key goes to the page in the frame when the focus is there.
    frame.addEventListener('load', () =>
      frame.contentWindow.addEventListener('keydown', (key) => {
        if (key.key === 'Escape' && !key.defaultPrevented) dialog.close();
      }),
    );
    const bar = document.createElement('div');
    bar.className = 'wbd-bar';
    bar.append(button('close', 'Close', () => dialog.close()));
    dialog.append(bar, frame);
    dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
    document.body.append(dialog);
    modal(dialog, () => {
      dialog.remove();
      link.focus({ preventScroll: true });
    });
  });
}

const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/;
const isNewTab = (event) => event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;

/** A picture with no demo opens at the full size. */
function enlarge(img) {
  if (img.closest('button, .wbd') || img.dataset.wbd) return;
  const link = img.closest('a');
  if (link && IMAGE.test(link.pathname)) {
    // The link goes to the file of the picture (the recordings of Harnessed).
    img.dataset.wbd = 'picture';
    link.addEventListener('click', (event) => {
      if (isNewTab(event)) return;
      event.preventDefault();
      showPicture(img, link, link.href);
    });
    return;
  }
  if (link) return openPage(link, img);
  img.dataset.wbd = 'picture';
  const box = img.parentElement;
  if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
  const label = img.alt ? `Open at the full size: ${img.alt}` : 'Open at the full size';
  const show = () => showPicture(img, open);
  const open = button('open', label, show);
  open.classList.add('wbd-over');
  // A click on the picture does the same. The button is for the keyboard and the screen reader.
  img.addEventListener('click', show);
  img.after(open);
}

/** Opens a picture at its full size. The focus goes back to `open`. */
function showPicture(img, open, src = img.currentSrc || img.src) {
  const dialog = document.createElement('dialog');
  dialog.className = 'wbd wbd-picture wbd-live';
  dialog.setAttribute('aria-label', img.alt || 'Picture');
  const large = new Image();
  large.src = src;
  large.alt = img.alt;
  const bar = document.createElement('div');
  bar.className = 'wbd-bar';
  bar.append(button('close', 'Close', () => dialog.close()));
  dialog.append(bar, large);
  dialog.addEventListener('click', (event) => event.target === bar || dialog.close());
  document.body.append(dialog);
  modal(dialog, () => {
    dialog.remove();
    open?.focus({ preventScroll: true });
  });
}

/** The slug of the page: "" for the Workbench page, "truss" for truss/, null for another page. */
export function pageOf(href, hub = HUB) {
  const path = href.split(/[?#]/)[0];
  const match = path.startsWith(hub) && /^(?:([a-z0-9-]+)\/)?(?:index\.html)?$/.exec(path.slice(hub.length));
  return match ? (match[1] ?? '') : null;
}

async function start() {
  const page = pageOf(location.href);
  if (page !== null) {
    const answer = await fetch(`${HUB}demos/manifest.json`).catch(() => null);
    const manifest = answer?.ok ? await answer.json().catch(() => []) : [];
    for (const entry of manifest) {
      if (entry.page !== page) continue;
      const target = document.querySelector(entry.replaces);
      if (!target) {
        console.warn(`The demo ${entry.name} has no place in this page: ${entry.replaces}`);
        continue;
      }
      target.dataset.wbd = 'demo';
      const demo = new Demo(entry, target);
      demos.add(demo);
      near.observe(target);
    }
  }
  // Each picture of a page. The logos and the badges are small, and they are not pictures.
  for (const img of document.querySelectorAll('.wb-page img')) if (img.offsetWidth > 240) enlarge(img);
  // An Ember app renders the pages of a guide, so nothing goes in its DOM: a click opens the picture.
  const picture = (target) =>
    target.matches?.('article img, main img') &&
    target.offsetWidth > 240 &&
    !target.closest('a, button, .wb-page') &&
    target;
  document.addEventListener('pointerover', ({ target }) => {
    if (picture(target)) target.dataset.wbd ??= 'guide';
  });
  document.addEventListener('click', ({ target }) => {
    if (picture(target)) showPicture(target);
  });
}

if (typeof document !== 'undefined') void start();
