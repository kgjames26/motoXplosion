/**
 * v2.95: languages. The game is written in French; every other language is a dictionary
 * src/i18n/<lang>.json mapping the French text to its translation (downloaded only for the chosen
 * language). Rather than threading a key through every screen, the page itself is translated as
 * it is drawn: every text and every title / aria-label / placeholder put into the document goes
 * through tr(). Texts built with numbers or names use patterns: "Termine {} niveaux à {}" in the
 * dictionary, "Finish {0} levels in {1}" in the translation; captured names are translated too.
 * Elements marked data-noi18n (player names, room codes, the LANGUAGE button) are left alone.
 * The language is chosen at the first launch, then in the settings (LANGUAGE); changing it reloads.
 */
export type Lang = 'fr' | 'en' | 'nl' | 'de' | 'ja' | 'ko';
export const LANGS: { id: Lang; name: string }[] = [
  { id: 'fr', name: 'Français' },
  { id: 'en', name: 'English' },
  { id: 'nl', name: 'Nederlands' },
  { id: 'de', name: 'Deutsch' },
  { id: 'ja', name: '日本語' },
  { id: 'ko', name: '한국어' },
];
const KEY = 'mx.lang';

function stored(): Lang | null {
  try {
    const v = localStorage.getItem(KEY) as Lang | null;
    return v && LANGS.some((l) => l.id === v) ? v : null;
  } catch {
    return null;
  }
}
/** The browser's language, if the game has it. */
export function deviceLang(): Lang {
  const n = (navigator.language || 'fr').slice(0, 2).toLowerCase();
  return (LANGS.find((l) => l.id === n)?.id ?? 'en') as Lang;
}
/** True until a language has been chosen once. */
export const firstLaunch = (): boolean => stored() === null;
export const lang: Lang = stored() ?? deviceLang();

export function setLang(l: Lang): void {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* storage unavailable */
  }
  if (l !== lang) location.reload();
}

// ------------------------------------------------------------------ dictionary
let dict: Record<string, string> | null = null;
let pats: { re: RegExp; out: string; lit: number }[] = [];
const cache = new Map<string, string>();
const HAS_TEXT = /[A-Za-zÀ-ÿ]/;

function compile(d: Record<string, string>): void {
  dict = d;
  pats = [];
  for (const [k, v] of Object.entries(d)) {
    if (!k.includes('{}')) continue;
    const parts = k.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    pats.push({ re: new RegExp(`^${parts.join('(.+?)')}$`, 's'), out: v, lit: k.replace(/\{\}/g, '').length });
  }
  pats.sort((a, b) => b.lit - a.lit); // the most specific pattern first
  cache.clear();
}

function core(s: string): string | null {
  const d = dict!;
  const hit = d[s];
  if (hit !== undefined) return hit;
  for (const p of pats) {
    const m = p.re.exec(s);
    if (!m) continue;
    return p.out.replace(/\{(\d)\}/g, (_, i: string) => {
      const c = m[Number(i) + 1] ?? '';
      return d[c.trim()] !== undefined ? c.replace(c.trim(), d[c.trim()]) : c;
    });
  }
  return null;
}

/** A French text in the current language (unchanged when there is no translation). */
export function tr(s: string): string {
  if (!dict || !s || !HAS_TEXT.test(s)) return s;
  const c = cache.get(s);
  if (c !== undefined) return c;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
  const t = core(m[2]);
  const out = t === null ? s : m[1] + t + m[3];
  if (cache.size > 4000) cache.clear();
  cache.set(s, out);
  return out;
}
/** Same, with values: tf('Niveau {} atteint', 5). */
export function tf(s: string, ...v: (string | number)[]): string {
  let i = 0;
  return tr(s.replace(/\{\}/g, () => String(v[i++] ?? '')));
}

// ------------------------------------------------------------------ the page
const ATTRS = ['title', 'aria-label', 'placeholder'];
const written = new WeakMap<Node, string>();
const skip = (el: Element | null): boolean => !!el && (el.closest('[data-noi18n],script,style') !== null);

function doText(n: Text): void {
  const v = n.data;
  if (written.get(n) === v || skip(n.parentElement)) return;
  const t = tr(v);
  written.set(n, t);
  if (t !== v) n.data = t;
}
function doAttrs(el: Element): void {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const t = tr(v);
    if (t !== v) el.setAttribute(a, t);
  }
}
function walk(root: Node): void {
  if (root.nodeType === 3) return doText(root as Text);
  if (root.nodeType !== 1) return;
  const el = root as Element;
  doAttrs(el);
  const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? doText(n as Text) : doAttrs(n as Element);
}

function start(d: Record<string, string>): void {
  compile(d);
  walk(document.body);
  document.title = tr(document.title);
  // texts drawn by the style sheet
  document.documentElement.style.setProperty('--niv-label', JSON.stringify(tr('NIV')));
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target as Text);
      else if (m.type === 'attributes') doAttrs(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

/** Load the dictionary of the current language and translate the page from now on. */
export function initI18n(): Promise<void> {
  document.documentElement.lang = lang;
  if (lang === 'fr') return Promise.resolve();
  document.documentElement.classList.add('i18n-wait');
  const loaders: Record<Exclude<Lang, 'fr'>, () => Promise<{ default: Record<string, string> }>> = {
    en: () => import('./i18n/en.json'),
    nl: () => import('./i18n/nl.json'),
    de: () => import('./i18n/de.json'),
    ja: () => import('./i18n/ja.json'),
    ko: () => import('./i18n/ko.json'),
  };
  return loaders[lang]()
    .then((m) => start(m.default))
    .catch(() => {
      /* offline before the dictionary was ever fetched: French for now */
    })
    .finally(() => document.documentElement.classList.remove('i18n-wait'));
}

/** The first-launch language picker (and the one behind LANGUAGE in the settings). */
export function openLangPicker(first: boolean, onDone?: () => void): void {
  const ov = document.createElement('div');
  ov.className = 'lang-ov';
  ov.setAttribute('data-noi18n', '');
  const cur = stored() ?? deviceLang();
  ov.innerHTML = `<div class="lang-box"><h2>LANGUAGE</h2><p>Choisis ta langue · Choose your language</p><div class="lang-grid">${LANGS.map(
    (l) => `<button class="lang-btn${l.id === cur ? ' sel' : ''}" data-l="${l.id}" lang="${l.id}">${l.name}</button>`,
  ).join('')}</div>${first ? '' : '<button class="btn-secondary lang-close">✕</button>'}</div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const b = el.closest<HTMLElement>('.lang-btn');
    if (b) {
      const l = b.dataset.l as Lang;
      ov.remove();
      setLang(l); // reloads when the language changes
      onDone?.();
      return;
    }
    if (!first && (el.closest('.lang-close') || el === ov)) ov.remove();
  });
}
