// Wordsmith: vocabulary by definitions and by context clues, K–12.
import { Classroom, creditCap, gradeLabel, fmtNum } from './classroom.js';
import { $, $$, esc, pick, shuffle, store, Sfx, buzz, confetti, toast, gradePicker, show, muteButton } from './kit.js';
import { TIERS, tierFor, prevTier, toWord } from './words.js';

Classroom.init({ id: 'wordsmith', subject: 'ela', title: 'Wordsmith' });
const db = store('wordsmith');
const state = {
  grade: db.get('grade', null),
  words: db.get('words', {}), // { word: { right, wrong, streak } }
  rounds: db.get('rounds', 0),
};
const save = () => Object.entries(state).forEach(([k, v]) => db.set(k, v));
const ROUND = 10;

const RANKS = [
  [0, '🔨', 'Apprentice'], [10, '🪓', 'Journeyman'], [30, '⚔️', 'Smith'],
  [60, '🛡️', 'Master Smith'], [100, '👑', 'Grandmaster'], [150, '💎', 'Diamond Wordsmith'],
];
const isForged = w => (state.words[w]?.streak || 0) >= 2;
const forgedCount = () => Object.keys(state.words).filter(isForged).length;

/* ───────────── home ───────────── */

function renderHome() {
  const n = forgedCount();
  let i = RANKS.length - 1;
  while (n < RANKS[i][0]) i--;
  const [, icon, name] = RANKS[i], next = RANKS[i + 1];
  $('[data-rank-icon]').textContent = icon;
  $('[data-rank]').textContent = name;
  $('[data-rank-bar]').style.width = next ? `${((n - RANKS[i][0]) / (next[0] - RANKS[i][0])) * 100}%` : '100%';
  $('[data-rank-next]').textContent = next ? `${n} words forged · ${next[0] - n} more to ${next[2]}` : `${n} words forged · top rank!`;
  $('[data-forged-count]').textContent = `(${n})`;
  $$('[data-play]').forEach(b => (b.disabled = state.grade == null));
}

gradePicker($('[data-grades]'), { selected: state.grade, onPick: g => { state.grade = g; save(); renderHome(); Sfx.tick(); } });
muteButton($('[data-mute]'));
Classroom.mount($('[data-classroom]'));
$$('[data-go]').forEach(b => b.addEventListener('click', () => { renderHome(); show(b.dataset.go); }));

/* ───────────── building a round ───────────── */

function pickWords(grade) {
  const tier = tierFor(grade), prev = prevTier(tier);
  const cur = tier.words.map(e => toWord(e, tier));
  const old = prev ? prev.words.map(e => toWord(e, prev)) : [];
  // Unforged words first, a couple of review words from the tier below.
  const weight = w => (isForged(w.word) ? 0 : state.words[w.word] ? 2 : 1) + Math.random() * 1.5;
  const main = cur.sort((a, b) => weight(b) - weight(a)).slice(0, old.length ? ROUND - 2 : ROUND);
  const review = old.sort((a, b) => weight(b) - weight(a)).slice(0, ROUND - main.length);
  return { tier, list: shuffle(main.concat(review)) };
}

function distractors(w) {
  const tier = TIERS.find(t => t.id === w.tier);
  const pool = tier.words.map(e => toWord(e, tier)).filter(x => x.word !== w.word);
  const same = shuffle(pool.filter(x => x.pos === w.pos));
  const other = shuffle(pool.filter(x => x.pos !== w.pos));
  return same.concat(other).slice(0, 3).map(x => x.def);
}

const mark = (text, cls = 'hl') => esc(text).replace(/\*([^*]+)\*/, `<mark class="${cls}">$1</mark>`);
const plain = text => text.replace(/\*/g, '');

/* ───────────── a round ───────────── */

let R = null;
function start(mode) {
  if (state.grade == null) return;
  const { tier, list } = pickWords(state.grade);
  R = {
    mode, tier, grade: state.grade, i: 0, correct: 0, streak: 0, best: 0, started: performance.now(), log: [], forgedNow: [],
    qs: list.map((w, i) => ({ w, type: mode === 'mixed' ? (i % 2 ? 'context' : 'define') : mode, choices: shuffle([w.def, ...distractors(w)]) })),
  };
  // In mixed mode, shuffle the question types too.
  if (mode === 'mixed') R.qs = shuffle(R.qs);
  show('round');
  ask();
}

function ask() {
  const q = R.qs[R.i];
  const w = q.w;
  q.usePassage = q.type === 'context' && w.passage && Math.random() < 0.6;
  $('[data-embers]').innerHTML = R.qs.map((x, i) => `<span class="${i < R.i ? (R.log[i]?.ok ? 'ok' : 'no') : i === R.i ? 'now' : ''}"></span>`).join('');
  $('[data-streak]').textContent = R.streak >= 2 ? `🔥 ${R.streak}` : '';
  if (q.type === 'define') {
    $('[data-kind]').textContent = 'Definition';
    $('[data-body]').innerHTML = `<div class="word">${esc(w.word)}</div><span class="pos">${esc(w.pos)}</span>`;
    $('[data-ask]').innerHTML = `What does <b>${esc(w.word)}</b> mean?`;
  } else {
    $('[data-kind]').textContent = q.usePassage ? 'Context clues · passage' : 'Context clues';
    $('[data-body]').innerHTML = `<p class="${q.usePassage ? 'passage' : 'sentence'}">${mark(q.usePassage ? w.passage : w.sentence)}</p>`;
    const form = (q.usePassage ? w.passage : w.sentence).match(/\*([^*]+)\*/)[1];
    $('[data-ask]').innerHTML = `Based on the context, what does <mark class="hl">${esc(form)}</mark> most likely mean?`;
  }
  $('[data-choices]').innerHTML = q.choices.map((c, i) => `<button type="button" class="choice" data-c="${i}"><span class="choice__n">${'ABCD'[i]}</span><span>${esc(c)}</span></button>`).join('');
  $$('[data-c]').forEach(b => b.addEventListener('click', () => answer(+b.dataset.c, b)));
  $('[data-feedback]').innerHTML = '';
  $('[data-feedback]').className = 'feedback';
  $('[data-next]').hidden = true;
  R.locked = false;
}

function answer(i, btn) {
  if (R.locked) return;
  R.locked = true;
  window.speechSynthesis?.cancel();
  const q = R.qs[R.i], w = q.w;
  const ok = q.choices[i] === w.def;
  const rec = state.words[w.word] || { right: 0, wrong: 0, streak: 0 };
  const wasForged = rec.streak >= 2;
  if (ok) { R.correct++; R.streak++; R.best = Math.max(R.best, R.streak); rec.right++; rec.streak++; }
  else { R.streak = 0; rec.wrong++; rec.streak = 0; }
  state.words[w.word] = rec;
  if (!wasForged && rec.streak >= 2) R.forgedNow.push(w.word);
  R.log.push({ ok, w, type: q.type });
  $$('[data-c]').forEach(b => {
    b.disabled = true;
    if (q.choices[+b.dataset.c] === w.def) b.classList.add('is-right');
  });
  if (!ok) btn.classList.add('is-wrong');
  const fb = $('[data-feedback]');
  fb.className = `feedback feedback--${ok ? 'ok' : 'no'}`;
  const example = q.type === 'define' ? `<p class="feedback__ex">${mark(w.sentence)}</p>` : '';
  const clue = q.type === 'context' && !ok ? '<p class="feedback__tip">Tip: reread the words around it. What would make sense in their place?</p>' : '';
  fb.innerHTML = `<b>${ok ? pick(['Struck true!', 'Correct!', 'Sharp!', 'Well forged!']) : 'Not this time.'}</b>
    <p><b>${esc(w.word)}</b> <i>(${esc(w.pos)})</i>: ${esc(w.def)}.</p>${example}${clue}
    ${!wasForged && rec.streak >= 2 ? '<p class="feedback__forged">⚒️ Word forged!</p>' : ''}`;
  ok ? Sfx.good(R.streak) : Sfx.bad();
  buzz(ok ? 12 : [30, 40, 30]);
  $('[data-embers] span')?.parentElement.children[R.i].classList.add(ok ? 'ok' : 'no');
  const nx = $('[data-next]');
  nx.hidden = false;
  nx.textContent = R.i + 1 < R.qs.length ? 'Next word' : 'See results';
  nx.focus();
  save();
}

$('[data-next]').addEventListener('click', () => {
  R.i++;
  if (R.i < R.qs.length) ask();
  else finish();
});
$('[data-quit]').addEventListener('click', () => {
  window.speechSynthesis?.cancel();
  if (R.log.length && !confirm("End this round? Rounds you don't finish don't earn credits.")) return;
  renderHome();
  show('home');
});

/* ───────────── read aloud ───────────── */

$('[data-speak]').addEventListener('click', () => {
  if (!('speechSynthesis' in window)) return toast('Read aloud isn\'t available in this browser.');
  const q = R.qs[R.i], w = q.w;
  const intro = q.type === 'define' ? `${w.word}. What does ${w.word} mean?` : `${plain(q.usePassage ? w.passage : w.sentence)} What does ${(q.usePassage ? w.passage : w.sentence).match(/\*([^*]+)\*/)[1]} most likely mean?`;
  const text = `${intro} ${q.choices.map((c, i) => `${'ABCD'[i]}: ${c}.`).join(' ')}`;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = state.grade <= 3 ? 0.85 : 0.95;
  speechSynthesis.speak(u);
});

/* ───────────── results ───────────── */

function finish() {
  const seconds = (performance.now() - R.started) / 1000;
  const s = Classroom.record({ grade: R.grade, correct: R.correct, answered: R.qs.length, target: ROUND, seconds, mode: R.mode });
  state.rounds++;
  save();
  const pct = R.correct / R.qs.length;
  $('[data-r-title]').textContent = pct === 1 ? 'Flawless forging!' : pct >= 0.8 ? 'Strong work!' : pct >= 0.5 ? 'Good round' : 'Keep hammering';
  $('[data-r-sub]').textContent = `${{ define: 'Definitions', context: 'Context Clues', mixed: 'Mixed Forge' }[R.mode]} · ${gradeLabel(R.grade)} · ${R.tier.name} words`;
  $('[data-r-score]').textContent = `${R.correct}/${R.qs.length}`;
  $('[data-r-credits]').textContent = `+${fmtNum(s.credits)}`;
  $('[data-r-note]').textContent = pct < 0.5 ? 'Rounds need at least half right to earn credits.' : `A perfect round earns ${fmtNum(creditCap(R.grade))} credits at this grade. Best streak this round: ${R.best}.`;
  $('[data-r-forged]').innerHTML = R.forgedNow.length ? `<h3>Newly forged</h3><div class="chips">${R.forgedNow.map(w => `<span>${esc(w)}</span>`).join('')}</div>` : '';
  $('[data-recap]').innerHTML = `<h3>Round recap</h3>${R.log.map(l => `
    <div class="recap__row ${l.ok ? 'ok' : 'no'}"><span>${l.ok ? '✓' : '✗'}</span><b>${esc(l.w.word)}</b><span>${esc(l.w.def)}</span></div>`).join('')}`;
  show('results');
  if (pct >= 0.8) { Sfx.win(); confetti({ colors: ['#ffd35e', '#ff9f43', '#ff5a1f', '#fff3c4'] }); }
  renderHome();
}
$('[data-again]').addEventListener('click', () => start(R.mode));
$$('[data-play]').forEach(b => b.addEventListener('click', () => start(b.dataset.play)));

/* ───────────── forge ───────────── */

let forgeTier = null;
function renderForge() {
  forgeTier ||= state.grade != null ? tierFor(state.grade).id : 'A';
  $('[data-tabs]').innerHTML = TIERS.map(t => {
    const n = t.words.filter(e => isForged(e[0])).length;
    return `<button type="button" role="tab" class="tab" aria-selected="${t.id === forgeTier}" data-tier="${t.id}">${t.name} <small>${n}/${t.words.length}</small></button>`;
  }).join('');
  $$('[data-tier]').forEach(b => b.addEventListener('click', () => { forgeTier = b.dataset.tier; renderForge(); }));
  const tier = TIERS.find(t => t.id === forgeTier);
  $('[data-wordlist]').innerHTML = `<p class="muted small">${tier.grades.map(g => gradeLabel(g)).join(' and ')}</p>` + tier.words.map(e => {
    const w = toWord(e, tier), rec = state.words[w.word];
    const cls = isForged(w.word) ? 'forged' : rec ? 'seen' : 'new';
    return `<details class="wl wl--${cls}"><summary><span class="wl__dot"></span><b>${esc(w.word)}</b><i>${esc(w.pos)}</i>${rec ? `<small>${rec.right}✓ ${rec.wrong}✗</small>` : ''}</summary><p>${esc(w.def)}.</p><p class="wl__ex">${mark(w.sentence)}</p></details>`;
  }).join('');
}
$('[data-open-forge]').addEventListener('click', () => { renderForge(); show('forge'); });

renderHome();
show('home');
