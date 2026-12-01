// Shared helpers for Diamond Hands learning games: DOM, randomness, storage, sound, confetti,
// the grade picker and toasts. Each game keeps its own copy.

import { GRADES, gradeShort, gradeLabel, gradeBand, creditCap, fmtNum } from './classroom.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ───────────── randomness ───────────── */

export const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sample = (arr, n) => shuffle(arr).slice(0, n);

/* ───────────── storage (namespaced per game) ───────────── */

export function store(ns) {
  const k = key => `${ns}.${key}`;
  return {
    get(key, fallback) {
      try {
        const v = JSON.parse(localStorage.getItem(k(key)) || 'null');
        return v ?? fallback;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem(k(key), JSON.stringify(value)); } catch { /* storage blocked */ }
      return value;
    },
  };
}

/* ───────────── sound ───────────── */

let ctx = null;
const prefs = store('dhd.games');
export const Sfx = {
  get muted() { return prefs.get('muted', false); },
  set muted(v) { prefs.set('muted', !!v); },
  tone(freq, dur = 0.12, { type = 'sine', vol = 0.12, delay = 0, slide = 0 } = {}) {
    if (Sfx.muted) return;
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* no audio */ }
  },
  good(streak = 0) {
    const base = 523 * 2 ** (Math.min(streak, 12) / 12);
    Sfx.tone(base, 0.1, { type: 'triangle' });
    Sfx.tone(base * 1.5, 0.14, { type: 'triangle', delay: 0.07 });
  },
  bad() { Sfx.tone(196, 0.22, { type: 'sawtooth', vol: 0.06, slide: 0.7 }); },
  tick() { Sfx.tone(880, 0.04, { type: 'square', vol: 0.03 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => Sfx.tone(f, 0.18, { type: 'triangle', delay: i * 0.09 })); },
  coin() { Sfx.tone(988, 0.06, { type: 'square', vol: 0.05 }); Sfx.tone(1319, 0.12, { type: 'square', vol: 0.05, delay: 0.06 }); },
};

/* ───────────── haptics ───────────── */

export const buzz = ms => { try { if (!Sfx.muted) navigator.vibrate?.(ms); } catch { /* no vibration */ } };

/* ───────────── confetti ───────────── */

export function confetti({ count = 90, colors = ['#7cf3ff', '#8fa2ff', '#c48bff', '#ff7ad9', '#ffd35e', '#5ee6a0'] } = {}) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'kit-confetti';
  c.width = innerWidth * devicePixelRatio;
  c.height = innerHeight * devicePixelRatio;
  document.body.appendChild(c);
  const g = c.getContext('2d');
  g.scale(devicePixelRatio, devicePixelRatio);
  const parts = Array.from({ length: count }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: pick(colors),
  }));
  let frame = 0;
  (function step() {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
      g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    if (++frame < 150) requestAnimationFrame(step);
    else c.remove();
  })();
}

/* ───────────── toast ───────────── */

let toastTimer;
export function toast(msg) {
  let el = $('.kit-toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'kit-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3000);
}

/* ───────────── grade picker ───────────── */

// Renders the K–12 grade grid. Each tile shows the most Classroom Credits a round can earn there.
// labels: optional { [grade]: 'Algebra 1' } shown under the number.
export function gradePicker(el, { selected = null, onPick, labels = {} } = {}) {
  const bands = ['Elementary', 'Middle School', 'High School'];
  el.innerHTML = bands.map(band => `
    <div class="kit-band">
      <h3 class="kit-band__h">${band}</h3>
      <div class="kit-grades">
        ${GRADES.filter(g => gradeBand(g) === band).map(g => `
          <button type="button" class="kit-grade${g === selected ? ' is-on' : ''}" data-grade="${g}" aria-pressed="${g === selected}" aria-label="${gradeLabel(g)}${labels[g] ? `, ${labels[g]}` : ''}: up to ${creditCap(g)} credits a round">
            <span class="kit-grade__n">${gradeShort(g)}</span>
            ${labels[g] ? `<span class="kit-grade__sub">${esc(labels[g])}</span>` : ''}
            <span class="kit-grade__cr">◆ ${fmtNum(creditCap(g))}</span>
          </button>`).join('')}
      </div>
    </div>`).join('');
  $$('[data-grade]', el).forEach(b => b.addEventListener('click', () => {
    $$('[data-grade]', el).forEach(x => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    onPick?.(+b.dataset.grade);
  }));
}

/* ───────────── screens ───────────── */

// Show one <section data-screen="name"> at a time.
export function show(name) {
  $$('[data-screen]').forEach(s => { s.hidden = s.dataset.screen !== name; });
  window.scrollTo(0, 0);
  const h = $(`[data-screen="${name}"] h1, [data-screen="${name}"] h2`);
  h?.setAttribute('tabindex', '-1');
  h?.focus({ preventScroll: true });
}

export function muteButton(btn) {
  const sync = () => {
    btn.textContent = Sfx.muted ? '🔇' : '🔊';
    btn.setAttribute('aria-label', Sfx.muted ? 'Turn sound on' : 'Turn sound off');
    btn.setAttribute('aria-pressed', String(!Sfx.muted));
  };
  btn.addEventListener('click', () => { Sfx.muted = !Sfx.muted; sync(); });
  sync();
}

export const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Run fn with Math.random replaced by a seeded generator (same seed → same questions), e.g. daily challenges.
export function withSeed(seed, fn) {
  let s = typeof seed === 'number' ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const real = Math.random;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try { return fn(); } finally { Math.random = real; }
}
