// Diamond Classroom: Classroom Credits for Diamond Hands learning games.
//
// One copy of this file lives in Diamond Hub and in every learning game, so credits are worked out
// the same way everywhere. Keep the copies identical (Diamond Hub's README says how).
//
// HOW CREDITS FLOW (no server, no accounts)
//   1. A game records each finished round with Classroom.record(). Credits depend on the grade level
//      the student picked and how well they did. Higher grades earn exponentially more.
//   2. The round lands in this browser's ledger (localStorage). When the hub and the game are on the
//      same site (both on diamondhands89.github.io), Diamond Hub reads that ledger directly. Otherwise
//      the game's "Send to Diamond Hub" button opens the hub with the rounds in the link.
//   3. In Diamond Hub, a student joins a teacher's class with a join link and sends the teacher a
//      progress report (a link or code). The teacher imports it, and Diamond Hub applies the class's
//      credit policy: only games in a subject aligned with the course count, on a daily or weekly basis.
//
// Reports carry a checksum, so a mistyped or edited code is rejected, but anyone holding the class's
// join link could still forge one. Classroom Credits are a motivation tool, not a gradebook of record.
// Replacing this with accounts and a server later only needs this file's storage functions to change.

export const VERSION = 1;

// Where Diamond Hub lives. Games use it for "Send to Diamond Hub" when they were not opened from the
// hub (when they were, the hub passes its own address in the link and that wins).
export const DEFAULT_HUB = 'https://diamondhands89.github.io/Diamond-Hub/';

const KEY = 'dhd.classroom.v1';
const K = {
  sessions: `${KEY}.sessions`,
  link: `${KEY}.link`,
  sent: `${KEY}.sent`,
  students: `${KEY}.students`,
  teacher: `${KEY}.teacher`,
};
const MAX_SESSIONS = 4000;

/* ───────────── grades and credits ───────────── */

export const GRADES = Array.from({ length: 13 }, (_, g) => g); // 0 = Kindergarten … 12
export const gradeShort = g => (g === 0 ? 'K' : String(g));
export const gradeLabel = g => (g === 0 ? 'Kindergarten' : `Grade ${g}`);
export const gradeBand = g => (g <= 5 ? 'Elementary' : g <= 8 ? 'Middle School' : 'High School');

// The most Classroom Credits one round can earn at grade g. Exponential: about 1.75× per grade.
// K–5 earn 1 to 10, middle school 18 to 54, high school 94 up to 503.
export const GROWTH = 1.75;
export function creditCap(g) {
  return Math.max(1, Math.round(10 * GROWTH ** (clampGrade(g) - 5)));
}
export const clampGrade = g => Math.min(12, Math.max(0, Math.round(Number(g) || 0)));

// Credits for one round. `target` is how many questions make a full round; answering fewer scales the
// reward down. Accuracy counts more than speed, and a round under 50% correct earns nothing, so
// guessing through multiple choice doesn't pay.
export function creditsFor({ grade, correct, answered, target = 10, minAnswered = 3 }) {
  if (!answered || answered < Math.min(minAnswered, target)) return 0;
  const accuracy = Math.max(0, Math.min(1, correct / answered));
  if (accuracy < 0.5) return 0;
  const completion = Math.min(1, answered / Math.max(1, target));
  const cap = creditCap(grade);
  let credits = Math.round(cap * accuracy ** 1.5 * completion);
  if (credits === 0 && accuracy >= 0.6 && completion >= 0.5) credits = 1;
  return credits;
}

/* ───────────── subjects ───────────── */

// What each game teaches.
export const GAME_SUBJECTS = {
  math: 'Math',
  ela: 'English Language Arts',
  civics: 'Civics & Government',
};

// Courses a teacher can create, and which game subjects count toward each.
export const COURSES = {
  math: { label: 'Math', counts: ['math'] },
  ela: { label: 'English Language Arts', counts: ['ela'] },
  reading: { label: 'Reading & Literacy', counts: ['ela'] },
  social: { label: 'Social Studies', counts: ['civics'] },
  civics: { label: 'Civics & Government', counts: ['civics'] },
  history: { label: 'U.S. History', counts: ['civics'] },
  homeroom: { label: 'Homeroom / Advisory (all learning games)', counts: ['math', 'ela', 'civics'] },
};
export const courseCounts = (course, subject) => !!COURSES[course]?.counts.includes(subject);

// The learning games. `id` matches the game's id in Diamond Hub's catalog.
export const LEARNING_GAMES = {
  'digit-dash': { title: 'Digit Dash', subject: 'math', url: 'https://diamondhands89.github.io/Math-1/' },
  'problem-pathfinder': { title: 'Problem Pathfinder', subject: 'math', url: 'https://diamondhands89.github.io/Math-2/' },
  'concept-vault': { title: 'Concept Vault', subject: 'math', url: 'https://diamondhands89.github.io/Math-3/' },
  wordsmith: { title: 'Wordsmith', subject: 'ela', url: 'https://diamondhands89.github.io/Vocab-1/' },
  'we-the-players': { title: 'We the Players', subject: 'civics', url: 'https://diamondhands89.github.io/Civics-1/' },
};

/* ───────────── storage ───────────── */

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const uid = (n = 10) => {
  const a = new Uint8Array(n);
  (globalThis.crypto || { getRandomValues: x => x.map(() => Math.random() * 256) }).getRandomValues(a);
  return Array.from(a, b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
};

// A session (one finished round):
//   { id, game, subject, grade, correct, answered, seconds, credits, ts, sid, mode }
export const Ledger = {
  all: () => read(K.sessions, []).filter(validSession),
  save(list) {
    list.sort((a, b) => a.ts - b.ts);
    if (list.length > MAX_SESSIONS) list = list.slice(-MAX_SESSIONS);
    return write(K.sessions, list);
  },
  add(sessions) {
    const list = Ledger.all();
    const seen = new Set(list.map(s => s.id));
    const fresh = sessions.filter(s => validSession(s) && !seen.has(s.id));
    if (fresh.length) Ledger.save(list.concat(fresh));
    return fresh;
  },
  update(fn) {
    Ledger.save(Ledger.all().map(fn));
  },
};

function validSession(s) {
  return s && typeof s.id === 'string' && typeof s.game === 'string' && Number.isFinite(s.ts)
    && Number.isFinite(s.credits) && s.credits >= 0 && Number.isFinite(s.grade);
}

/* ───────────── dates ───────────── */

const pad = n => String(n).padStart(2, '0');
export const dayKey = ts => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
// Weeks start on Monday.
export const weekKey = ts => {
  const d = new Date(ts);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d.getTime());
};
export const parseDay = key => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
};
export const fmtDay = (key, opts = { month: 'short', day: 'numeric' }) => new Date(parseDay(key)).toLocaleDateString(undefined, opts);
export const fmtNum = n => Math.round(n).toLocaleString('en-US');

/* ───────────── codes: compact, checksummed links ───────────── */

// cyrb53: a small, fast 53-bit string hash. A checksum, not cryptography.
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const SALT = 'diamond-classroom';

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64decode(s) {
  const bin = atob(String(s).trim().replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

// Every code is "<kind>.<base64url JSON>.<checksum>". The kind lets one paste box accept any code.
function pack(kind, body, key = '') {
  const json = JSON.stringify(body);
  return `${kind}.${b64encode(json)}.${cyrb53(SALT + kind + key + json)}`;
}
function unpack(code, kind, key = '') {
  const m = String(code || '').trim().match(/([a-z]+)\.([A-Za-z0-9_-]+)\.([a-z0-9]+)/);
  if (!m || m[1] !== kind) return null;
  try {
    const json = b64decode(m[2]);
    if (cyrb53(SALT + kind + key + json) !== m[3]) return null;
    return JSON.parse(json);
  } catch {
    return null;
  }
}
export const codeKind = code => String(code || '').trim().match(/([a-z]+)\.[A-Za-z0-9_-]+\.[a-z0-9]+/)?.[1] || null;

// Pull a code out of whatever was pasted: a bare code or a full Diamond Hub link.
export function extractCode(text) {
  const s = String(text || '').trim();
  const m = s.match(/[?&](?:d|c)=([a-z]+\.[A-Za-z0-9_-]+\.[a-z0-9]+)/);
  if (m) return m[1];
  const bare = s.match(/[a-z]+\.[A-Za-z0-9_-]+\.[a-z0-9]+/);
  return bare ? bare[0] : '';
}

const SESSION_FIELDS = ['id', 'game', 'subject', 'grade', 'correct', 'answered', 'seconds', 'credits', 'ts', 'sid', 'mode'];
const toRow = s => SESSION_FIELDS.map(f => s[f] ?? null);
const fromRow = r => Object.fromEntries(SESSION_FIELDS.map((f, i) => [f, r[i] ?? undefined]));

// Claim: rounds played in a game, carried to Diamond Hub in a link.
export const encodeClaim = sessions => pack('claim', { v: VERSION, s: sessions.map(toRow) });
export function decodeClaim(code) {
  const body = unpack(code, 'claim');
  return body && Array.isArray(body.s) ? body.s.map(fromRow).filter(validSession) : null;
}

/* ───────────── teacher policy ───────────── */

// policy: { basis: 'daily' | 'weekly', minMinutes, cap (0 = no cap), minGrade }
export const DEFAULT_POLICY = { basis: 'weekly', minMinutes: 30, cap: 0, minGrade: 0 };

export function policySummary(p, course) {
  const per = p.basis === 'daily' ? 'day' : 'week';
  const parts = [
    `${COURSES[course]?.label || 'Course'} games count`,
    p.minMinutes > 0 ? `play ${p.minMinutes}+ min a ${per} to earn` : `credits count every ${per}`,
  ];
  if (p.cap > 0) parts.push(`up to ${fmtNum(p.cap)} credits a ${per}`);
  if (p.minGrade > 0) parts.push(`${gradeLabel(p.minGrade)} level or higher`);
  return parts.join(' · ');
}

// Rows: [{ day, game, subject, grade, seconds, credits, count }]. Returns periods, newest first:
// [{ key, label, minutes, raw, awarded, qualifies, count, games: {gameId: credits} }]
export function applyPolicy(rows, course, policy) {
  const p = { ...DEFAULT_POLICY, ...policy };
  const periods = new Map();
  for (const r of rows) {
    if (!courseCounts(course, r.subject) || r.grade < p.minGrade) continue;
    const key = p.basis === 'daily' ? r.day : weekKey(parseDay(r.day));
    const per = periods.get(key) || { key, minutes: 0, raw: 0, count: 0, games: {} };
    per.minutes += r.seconds / 60;
    per.raw += r.credits;
    per.count += r.count;
    per.games[r.game] = (per.games[r.game] || 0) + r.credits;
    periods.set(key, per);
  }
  return [...periods.values()]
    .map(per => {
      const qualifies = per.minutes >= p.minMinutes;
      const awarded = qualifies ? (p.cap > 0 ? Math.min(p.cap, per.raw) : per.raw) : 0;
      const label = p.basis === 'daily' ? fmtDay(per.key, { weekday: 'short', month: 'short', day: 'numeric' }) : `Week of ${fmtDay(per.key)}`;
      return { ...per, label, qualifies, awarded };
    })
    .sort((a, b) => (a.key < b.key ? 1 : -1));
}

export const periodKeyNow = basis => (basis === 'daily' ? dayKey(Date.now()) : weekKey(Date.now()));

// Sessions → daily rows (what a report carries and applyPolicy reads).
export function dailyRows(sessions) {
  const map = new Map();
  for (const s of sessions) {
    const day = dayKey(s.ts);
    const k = `${day}|${s.game}|${s.grade}`;
    const r = map.get(k) || { day, game: s.game, subject: s.subject, grade: s.grade, seconds: 0, credits: 0, count: 0 };
    r.seconds += s.seconds || 0;
    r.credits += s.credits;
    r.count += 1;
    map.set(k, r);
  }
  return [...map.values()];
}

/* ───────────── classes (join links) and reports ───────────── */

// A class as the student holds it: { id, key, name, teacher, course, policy, joined }
export const encodeClass = c => pack('class', { v: VERSION, i: c.id, k: c.key, n: c.name, t: c.teacher, c: c.course, p: c.policy });
export function decodeClass(code) {
  const b = unpack(code, 'class');
  if (!b || !b.i || !b.k || !COURSES[b.c]) return null;
  return { id: b.i, key: b.k, name: String(b.n || 'Class').slice(0, 80), teacher: String(b.t || '').slice(0, 80), course: b.c, policy: { ...DEFAULT_POLICY, ...b.p } };
}

// A report: one student's aligned daily rows for one class, checksummed with the class key.
export function encodeReport(student, cls, sessions) {
  const aligned = sessions.filter(s => courseCounts(cls.course, s.subject) && s.ts >= (cls.joined || 0) - 7 * 864e5);
  const rows = dailyRows(aligned).map(r => [r.day, r.game, r.subject, r.grade, Math.round(r.seconds), r.credits, r.count]);
  return pack('report', { v: VERSION, c: cls.id, u: student.id, n: student.name, at: Date.now(), r: rows }, cls.key);
}
// Teachers decode with the keys of the classes they own.
export function decodeReport(code, classes) {
  for (const cls of classes) {
    const b = unpack(code, 'report', cls.key);
    if (b && b.c === cls.id) {
      const rows = (b.r || []).map(([day, game, subject, grade, seconds, credits, count]) => ({ day, game, subject, grade, seconds, credits, count }))
        .filter(r => /^\d{4}-\d\d-\d\d$/.test(r.day) && Number.isFinite(r.credits) && r.credits >= 0);
      return { classId: cls.id, student: { id: String(b.u), name: String(b.n || 'Student').slice(0, 60) }, at: b.at, rows };
    }
  }
  return null;
}

/* ───────────── students (Diamond Hub side) ───────────── */

// { active: id, list: [{ id, name, created, classes: [class + joined] }] }
export const Students = {
  get: () => read(K.students, { active: null, list: [] }),
  save: v => write(K.students, v),
  active() {
    const v = Students.get();
    return v.list.find(s => s.id === v.active) || null;
  },
  create(name) {
    const v = Students.get();
    const s = { id: uid(10), name: String(name).trim().slice(0, 40) || 'Student', created: Date.now(), classes: [] };
    v.list.push(s);
    v.active = s.id;
    Students.save(v);
    return s;
  },
  switchTo(id) {
    const v = Students.get();
    if (v.list.some(s => s.id === id)) { v.active = id; Students.save(v); }
  },
  patch(id, fn) {
    const v = Students.get();
    const s = v.list.find(x => x.id === id);
    if (s) { fn(s); Students.save(v); }
    return s;
  },
  remove(id) {
    const v = Students.get();
    v.list = v.list.filter(s => s.id !== id);
    if (v.active === id) v.active = v.list[0]?.id || null;
    Students.save(v);
  },
};

// Sessions that belong to a student: tagged with their id, or untagged (played without opening the
// game from Diamond Hub). Untagged rounds are claimed by whichever student is active when the hub sees them.
export function sessionsFor(student) {
  if (!student) return [];
  const all = Ledger.all();
  if (all.some(s => !s.sid)) {
    Ledger.update(s => (s.sid ? s : { ...s, sid: student.id }));
    return Ledger.all().filter(s => s.sid === student.id);
  }
  return all.filter(s => s.sid === student.id);
}

/* ───────────── teacher (Diamond Hub side) ───────────── */

// { classes: [{ id, key, name, teacher, course, policy, created, students: { [sid]: { name, at, rows } } }] }
export const Teacher = {
  get: () => read(K.teacher, { classes: [] }),
  save: v => write(K.teacher, v),
  find: id => Teacher.get().classes.find(c => c.id === id) || null,
  create({ name, teacher, course, policy }) {
    const v = Teacher.get();
    const c = { id: uid(8), key: uid(16), name: String(name).trim().slice(0, 80) || 'My class', teacher: String(teacher || '').trim().slice(0, 80), course, policy: { ...DEFAULT_POLICY, ...policy }, created: Date.now(), students: {} };
    v.classes.push(c);
    Teacher.save(v);
    return c;
  },
  patch(id, fn) {
    const v = Teacher.get();
    const c = v.classes.find(x => x.id === id);
    if (c) { fn(c); Teacher.save(v); }
    return c;
  },
  remove(id) {
    const v = Teacher.get();
    v.classes = v.classes.filter(c => c.id !== id);
    Teacher.save(v);
  },
  // Each report is a full snapshot of the student's rows, so importing replaces what was there.
  importReport(code) {
    const rep = decodeReport(code, Teacher.get().classes);
    if (!rep) return null;
    let stale = false;
    Teacher.patch(rep.classId, c => {
      const prev = c.students[rep.student.id];
      if (prev && prev.at > rep.at) { stale = true; return; }
      c.students[rep.student.id] = { name: rep.student.name, at: rep.at, rows: rep.rows };
    });
    return { ...rep, stale };
  },
};

/* ───────────── game side ───────────── */

let game = null;

export const Classroom = {
  // Call once when the game loads: Classroom.init({ id: 'digit-dash', subject: 'math', title: 'Digit Dash' })
  init(opts) {
    game = { ...opts };
    // Opened from Diamond Hub: ?dh=<hub address>&sid=<student id>&sn=<student name>
    const q = new URLSearchParams(location.search);
    if (q.has('dh')) {
      const hub = safeHub(q.get('dh'));
      if (hub) write(K.link, { hub, sid: q.get('sid') || null, name: (q.get('sn') || '').slice(0, 40) || null, at: Date.now() });
      // Tidy the address bar so a shared link doesn't carry someone else's name.
      history.replaceState(null, '', location.pathname + location.hash);
    }
    return Classroom;
  },
  link: () => read(K.link, null),
  hubUrl: () => Classroom.link()?.hub || DEFAULT_HUB,
  student: () => {
    const l = Classroom.link();
    return l?.sid ? { id: l.sid, name: l.name } : null;
  },
  forget() { write(K.link, null); },
  sameSiteAsHub() {
    try { return new URL(Classroom.hubUrl()).origin === location.origin; } catch { return false; }
  },

  // Record a finished round. Returns the saved session (with .credits).
  record({ grade, correct, answered, target, seconds, mode = 'play', credits }) {
    if (!game) throw new Error('Classroom.init() first');
    const g = clampGrade(grade);
    const s = {
      id: uid(12), game: game.id, subject: game.subject, grade: g,
      correct: Math.max(0, correct | 0), answered: Math.max(0, answered | 0),
      seconds: Math.max(0, Math.round(seconds || 0)),
      credits: Number.isFinite(credits) ? Math.max(0, Math.min(creditCap(g), Math.round(credits))) : creditsFor({ grade: g, correct, answered, target }),
      ts: Date.now(), sid: Classroom.student()?.id || null, mode,
    };
    Ledger.add([s]);
    document.dispatchEvent(new CustomEvent('classroomchange', { detail: s }));
    return s;
  },

  mine: () => Ledger.all().filter(s => s.game === game?.id),
  totals() {
    const mine = Classroom.mine();
    const today = dayKey(Date.now()), week = weekKey(Date.now());
    const sum = list => list.reduce((n, s) => n + s.credits, 0);
    return {
      today: sum(mine.filter(s => dayKey(s.ts) === today)),
      week: sum(mine.filter(s => weekKey(s.ts) === week)),
      all: sum(mine),
      rounds: mine.length,
      unsent: Classroom.unsent(),
    };
  },
  unsent() {
    if (Classroom.sameSiteAsHub()) return [];
    const sent = new Set(read(K.sent, []));
    return Classroom.mine().filter(s => !sent.has(s.id) && s.credits > 0);
  },
  // A Diamond Hub link that adds this game's unsent rounds to the student's hub.
  claimUrl() {
    const list = Classroom.unsent().slice(-400);
    if (!list.length) return null;
    return `${Classroom.hubUrl().split('#')[0]}#/classroom/claim?d=${encodeClaim(list)}`;
  },
  markSent() {
    const sent = new Set(read(K.sent, []));
    Classroom.unsent().forEach(s => sent.add(s.id));
    write(K.sent, [...sent].slice(-MAX_SESSIONS));
  },

  // A ready-made Classroom Credits card for a game's menu. Re-renders itself when credits change.
  mount(el) {
    const draw = () => {
      const t = Classroom.totals();
      const who = Classroom.student();
      const same = Classroom.sameSiteAsHub();
      const unsentCredits = t.unsent.reduce((n, s) => n + s.credits, 0);
      el.innerHTML = `
        <div class="dc-card">
          <div class="dc-head">
            <span class="dc-gem" aria-hidden="true">◆</span>
            <span class="dc-title">Classroom Credits</span>
            <span class="dc-subject">${esc(GAME_SUBJECTS[game.subject] || '')}</span>
          </div>
          <div class="dc-stats">
            <div><b>${fmtNum(t.today)}</b><span>today</span></div>
            <div><b>${fmtNum(t.week)}</b><span>this week</span></div>
            <div><b>${fmtNum(t.all)}</b><span>all time</span></div>
          </div>
          <p class="dc-note">${who ? `Playing as <b>${esc(who.name || 'student')}</b> · ` : ''}${
            same ? 'Credits show up in Diamond Classroom automatically.'
              : unsentCredits > 0 ? `${fmtNum(unsentCredits)} credits not in Diamond Hub yet.`
                : 'All credits are in Diamond Hub.'}</p>
          ${!same && unsentCredits > 0 ? '<button type="button" class="dc-btn" data-dc-send>Send to Diamond Hub</button>' : ''}
          <a class="dc-link" href="${esc(Classroom.hubUrl().split('#')[0])}#/classroom" target="_blank" rel="noopener">Open Diamond Classroom ↗</a>
        </div>`;
      el.querySelector('[data-dc-send]')?.addEventListener('click', () => {
        const url = Classroom.claimUrl();
        if (!url) return;
        Classroom.markSent();
        window.open(url, '_blank', 'noopener');
        draw();
      });
    };
    draw();
    document.addEventListener('classroomchange', draw);
    window.addEventListener('storage', e => { if (e.key?.startsWith(KEY)) draw(); });
    return draw;
  },
};

function safeHub(v) {
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) ? u.origin + u.pathname : null;
  } catch {
    return null;
  }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
