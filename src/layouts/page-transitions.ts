/*
  Page-to-page transitions on Astro's client router.

  Only what the reader tapped travels, and only if it is on screen on both pages: a post's
  title and Nr. move between an index (or the pager) and the post, where the number lands as
  the stamp. When the ground colour changes, the new page spreads as an ink blot from the
  tapped spot; on the same ground it fades in. The CSS for all of this lives in Base.astro.

  Only #page is swapped, so the music drawer next to it keeps playing.
*/
import { swapFunctions } from 'astro:transitions/client';

const TRAVELLERS = '.post .title, .post .nr, .row .t, .row .no, .pager .pt';

const nrOf = (url: string | undefined) => {
  const m = url && new URL(url, location.href).pathname.match(/^\/(\d+)\/?$/);
  return m ? String(Number(m[1])) : null;
};
const path = (url: string | undefined) => (url ? new URL(url, location.href).pathname.replace(/\/?$/, '/') : '');
const ground = () => document.documentElement.dataset.ground || 'pink';
const isPost = () => Boolean(document.documentElement.dataset.post);
const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
};

// Names set by this script on the current page, so an abandoned navigation can be undone.
let touched: [HTMLElement, string][] = [];
const name = (el: Element | null, n: string) => {
  if (!(el instanceof HTMLElement)) return;
  touched.push([el, el.style.viewTransitionName]);
  el.style.viewTransitionName = n;
};
const undo = () => {
  for (const [el, before] of touched.reverse()) el.style.viewTransitionName = before;
  touched = [];
};

const tagRow = (nr: string) => {
  const row = document.querySelector(`.row[data-nr="${nr.padStart(3, '0')}"]`);
  if (!row) return;
  name(row.querySelector('.t'), `post-title-${nr}`);
  name(row.querySelector('.no'), `post-nr-${nr}`);
};
const settle = () => {
  document.querySelectorAll(TRAVELLERS).forEach((el) => {
    if (!onScreen(el)) name(el, 'none');
  });
};
// An index that can list this page's post: the home index, or the post's own section.
const isIndex = (url: string | undefined, groundNow: string, onPost: boolean) => {
  const p = path(url);
  return (
    p === '/' ||
    (p === '/geschichten/' && groundNow === 'pink') ||
    (p === '/projekte/' && groundNow === 'butter') ||
    (!onPost && (p === '/geschichten/' || p === '/projekte/'))
  );
};
// The post heading and stamp only travel to pages that can hold their partner.
const unpairPost = () => {
  if (!isPost()) return;
  name(document.querySelector('.post .title'), 'none');
  name(document.querySelector('.post .nr'), 'none');
};

// Leaving this page for `to`.
const prepareOld = (to: string) => {
  undo();
  const nr = nrOf(to);
  if (nr) {
    tagRow(nr);
    name(document.querySelector(`.pager a[href="/${nr.padStart(3, '0')}/"] .pt`), `post-title-${nr}`);
    if (isPost()) name(document.querySelector('.post .nr'), 'post-stamp');
  } else if (!isIndex(to, ground(), isPost())) {
    unpairPost();
  }
  settle();
};
// Arrived from `from`.
const prepareNew = (from: string) => {
  touched = [];
  const nr = nrOf(from);
  if (nr) {
    tagRow(nr);
    if (isPost()) name(document.querySelector('.post .nr'), 'post-stamp');
  } else if (!isIndex(from, ground(), isPost())) {
    unpairPost();
  }
  settle();
};

// Where the reader tapped a link, so the ink can spread from that spot.
let tap: { x: number; y: number; t: number } | null = null;
addEventListener(
  'pointerdown',
  (e) => {
    if (!(e.target instanceof Element && e.target.closest('a[href]'))) return;
    tap = { x: e.clientX, y: e.clientY, t: Date.now() };
  },
  true,
);

// Ink only spreads when the ground colour changes; on the same ground the page simply fades in.
const placeInk = (before: string) => {
  let px = innerWidth * 0.5, py = innerHeight * 0.32;
  if (tap && Date.now() - tap.t < 3000) ({ x: px, y: py } = tap);
  tap = null;
  const html = document.documentElement;
  html.classList.toggle('ink-off', before === ground());
  const w = innerWidth, h = innerHeight;
  const far = Math.max(Math.hypot(px, py), Math.hypot(w - px, py), Math.hypot(px, h - py), Math.hypot(w - px, h - py));
  html.style.setProperty('--tap-x', `${px}px`);
  html.style.setProperty('--tap-y', `${py}px`);
  // The blot's narrowest radius is about 31% of its box; size it so even a notch clears the farthest corner.
  html.style.setProperty('--ink-end', `${Math.ceil(far / 0.31)}px`);
};

let leaving = { url: '', ground: 'pink' };

document.addEventListener('astro:before-preparation', (e) => {
  leaving = { url: e.from.href, ground: ground() };
  prepareOld(e.to.href);
});

// Swap only #page. Everything outside it (the music drawer) is left alone, so it never reloads.
document.addEventListener('astro:before-swap', (e) => {
  const doc = e.newDocument;
  e.swap = () => {
    const { deselectScripts, swapRootAttributes, swapHeadElements, saveFocus, swapBodyElement } = swapFunctions;
    deselectScripts(doc);
    swapRootAttributes(doc);
    swapHeadElements(doc);
    const restoreFocus = saveFocus();
    const oldPage = document.getElementById('page');
    const newPage = doc.getElementById('page');
    if (oldPage && newPage) oldPage.replaceWith(document.adoptNode(newPage));
    else swapBodyElement(doc.body, document.body);
    restoreFocus();
  };
});

document.addEventListener('astro:after-swap', () => {
  placeInk(leaving.ground);
  prepareNew(leaving.url);
});
