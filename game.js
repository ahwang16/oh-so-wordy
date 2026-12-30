'use strict';

const SAVE_KEY = 'oh-so-wordy';
const $ = (id) => document.getElementById(id);
const input = $('word');
const rack = $('rack');
const hasMouse = matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let base = '';      // the 7-letter word the rack comes from
let answers = [];   // every word to find
let found = new Set();
let order = [];     // rack order, as indexes into base
let picked = [];    // tiles in the current word, as indexes into base
let tiles = [];     // tile buttons, by index into base
let columns = [];   // { words, element, count }
let slots = new Map();

// ---------- Puzzle setup ----------

function canMake(word, letters) {
  const left = letters.split('');
  return [...word].every((ch) => {
    const i = left.indexOf(ch);
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}

function shuffled(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const spell = (indexes) => indexes.map((i) => base[i]).join('');

// A new order that looks different and never gives the long word away.
function newOrder(current) {
  const before = spell(current);
  let next;
  do next = shuffled(current);
  while (spell(next) === before || answers.includes(spell(next)));
  return next;
}

function load(word, saved) {
  base = word;
  answers = DICTIONARY.filter((w) => canMake(w, base));
  const validOrder = Array.isArray(saved?.order) && saved.order.slice().sort().join() === [...base].map((_, i) => i).join();
  order = validOrder ? saved.order : newOrder([...base].map((_, i) => i));
  found = new Set(Array.isArray(saved?.found) ? saved.found.filter((w) => answers.includes(w)) : []);
  picked = [];
  revealed = false;
  timeUp = false;
  stopClock();
  if (timerOn && !isDone()) {
    // A saved puzzle picks up where it left off. It has no time left to load if the player chose to keep playing.
    const left = saved ? saved.left : TIMER_LENGTH;
    if (left === 0) timeUp = true;
    else if (left > 0) startClock(Math.min(left, TIMER_LENGTH));
  }
  buildInventory();
  buildRack();
  clearMessage();
  $('inventory').scrollTo(0, 0);
  render();
  save();
  // Ready to type right away. Skipped on touch screens, where it would open the keyboard.
  if (hasMouse.matches && isPlaying()) focusInput();
}

function newPuzzle() {
  stopHold();
  let word;
  do word = PUZZLES[Math.floor(Math.random() * PUZZLES.length)];
  while (word === base);
  load(word);
}

function save() {
  // Time left on the timer: 0 when it has run out, null when this puzzle has no timer.
  const left = timeUp ? 0 : clock ? Math.max(1, clock.end - Date.now()) : null;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ base, found: [...found], order, timerOn, left, revealed }));
  } catch { /* Private browsing: the game still works, it just won't be remembered. */ }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    timerOn = saved?.timerOn === true;
    if (PUZZLES.includes(saved?.base) && !saved.revealed) return load(saved.base, saved);
  } catch { /* Unreadable save: start fresh. */ }
  newPuzzle();
}

// ---------- Drawing ----------

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildInventory() {
  slots = new Map();
  columns = [];
  for (let n = 3; n <= base.length; n++) {
    const words = answers.filter((w) => w.length === n);
    if (!words.length) continue;
    const element = make('section', 'column');
    element.style.setProperty('--letters', n);
    // On wide screens each length splits into even columns of up to eight words.
    element.style.setProperty('--rows', Math.ceil(words.length / Math.ceil(words.length / 8)));
    const count = make('p', 'count');
    const list = make('ul');
    for (const word of words) {
      const slot = make('li', 'slot');
      slots.set(word, slot);
      drawSlot(word);
      list.append(slot);
    }
    const head = make('div', 'head');
    head.append(make('h2', '', `${n} letters`), count);
    element.append(head, list);
    columns.push({ words, element, count });
  }
  $('columns').replaceChildren(...columns.map((c) => c.element));
}

function drawSlot(word, reveal) {
  const slot = slots.get(word);
  const isFound = found.has(word);
  const shown = isFound || revealed;
  const center = (el) => { const box = el.getBoundingClientRect(); return box.left + box.width / 2; };
  const dots = reveal ? [...slot.children].map(center) : [];
  slot.classList.toggle('missing', !shown);
  slot.classList.toggle('missed', shown && !isFound);
  slot.classList.toggle('reveal', Boolean(reveal));
  slot.replaceChildren();
  if (!shown) {
    slot.setAttribute('aria-label', `${word.length}-letter word, not found yet`);
    for (let i = 0; i < word.length; i++) slot.append(make('span', 'dot'));
  } else if (reveal) {
    slot.setAttribute('aria-label', isFound ? word : `${word}, missed`);
    [...word.toUpperCase()].forEach((ch, i) => {
      const letter = make('span', '', ch);
      letter.style.setProperty('--i', i);
      slot.append(letter);
    });
    // Each letter starts where its square was, since the two are spaced differently.
    const shifts = [...slot.children].map((letter, i) => dots[i] - center(letter));
    shifts.forEach((dx, i) => slot.children[i].style.setProperty('--dx', `${dx}px`));
  } else {
    slot.removeAttribute('aria-label');
    slot.textContent = word.toUpperCase();
  }
}

function buildRack() {
  tiles = [...base].map((ch, i) => {
    const tile = make('button', 'key tile', ch.toUpperCase());
    tile.type = 'button';
    tile.addEventListener('click', () => toggle(i));
    return tile;
  });
  rack.replaceChildren(...order.map((i) => tiles[i]));
}

function render() {
  const done = isDone();
  const count = `${found.size} of ${answers.length}`;
  $('progress-text').textContent = foundAll() ? 'You found every word!' : timeUp ? `Time’s up! ${count}` : `${count} words found`;
  $('progress-bar').style.width = `${(100 * found.size) / answers.length}%`;
  for (const { words, element, count } of columns) {
    const n = words.filter((w) => found.has(w)).length;
    count.textContent = `${n}/${words.length}`;
    element.classList.toggle('complete', n === words.length);
  }
  $('entry').hidden = !isPlaying();
  $('choices').hidden = !timeUp;
  $('next').hidden = !done;
  $('new-puzzle').hidden = done;
  drawTimer();
  renderWord();
}

function renderWord() {
  const word = spell(picked).toUpperCase();
  if (input.value !== word) input.value = word;
  tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', picked.includes(i)));
}

function replay(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // restart the animation
  el.classList.add(className);
}

let messageTimer;

function clearMessage() {
  clearTimeout(messageTimer);
  input.classList.remove('message');
  input.placeholder = 'Make a word';
}

function showMessage(message) {
  clearMessage();
  input.placeholder = message;
  input.classList.add('message');
  messageTimer = setTimeout(clearMessage, 1600);
  say(message);
}

function focusInput() {
  input.focus({ preventScroll: true });
  input.setSelectionRange(input.value.length, input.value.length);
}

function say(message) {
  $('status').textContent = '';
  requestAnimationFrame(() => { $('status').textContent = message; });
}

// ---------- Playing ----------

const foundAll = () => found.size === answers.length;
const isDone = () => revealed || foundAll();
const isPlaying = () => !isDone() && !timeUp;

function toggle(i) {
  if (!isPlaying()) return;
  picked = picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i];
  renderWord();
}

// Match typed letters to tiles, keeping tiles already in use and dropping letters not on the rack.
function setTyped(text) {
  const next = [];
  let missing = '';
  for (const ch of text.toLowerCase()) {
    const free = (i) => base[i] === ch && !next.includes(i);
    const tile = [picked[next.length], ...picked, ...order].find((i) => i !== undefined && free(i));
    if (tile !== undefined) next.push(tile);
    else if (/[a-z]/.test(ch)) missing = ch;
  }
  picked = next;
  renderWord();
  if (missing) {
    const message = base.includes(missing) ? `No more ${missing.toUpperCase()}s` : `No ${missing.toUpperCase()} in this puzzle`;
    if (picked.length) say(message);
    else showMessage(message);
    replay(input, 'shake');
  }
}

function reject(message) {
  picked = [];
  renderWord();
  showMessage(message);
  replay(input, 'shake');
}

function submit() {
  const word = spell(picked);
  if (!word || !isPlaying()) return;
  if (word.length < 3) return reject('3 letters or more');
  if (!answers.includes(word)) return reject('Not on the list');
  slots.get(word).scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  if (found.has(word)) {
    replay(slots.get(word), 'again');
    return reject('Already found');
  }
  found.add(word);
  if (isDone()) stopClock();
  picked = [];
  clearMessage();
  drawSlot(word, true);
  render();
  save();
  celebrate(word.length);
  if (isDone()) {
    say('You found every word!');
    order.forEach((tile, i) => {
      tiles[tile].style.setProperty('--i', i);
      tiles[tile].classList.add('cheer');
    });
    $('next').focus({ preventScroll: true });
  } else {
    say(`${word}. ${found.size} of ${answers.length} words found`);
  }
}

// ---------- Optional timer ----------

const TIMER_LENGTH = 2 * 60 * 1000;
const TIME_UP_PAUSE = 800; // ms before the choices work, so a key or tap meant for the game doesn't pick one
let timerOn = false; // the player's setting: whether each new puzzle starts with a timer
let clock = null;    // while counting down: { end, ticking }
let timeUp = false;  // waiting for the player to keep playing or see the words
let timeUpAt = 0;
let revealed = false; // gave up on this puzzle and saw the missed words

function startClock(time) {
  stopClock();
  clock = { end: Date.now() + time, ticking: setInterval(tick, 200) };
}

function stopClock() {
  clearInterval(clock?.ticking);
  clock = null;
}

// Counts from the time of day, so it stays right when the browser slows down a background tab.
function tick() {
  if (Date.now() < clock.end) return drawTimer();
  stopClock();
  stopHold();
  timeUp = true;
  timeUpAt = Date.now();
  document.activeElement?.blur(); // so Space and Enter make the choice instead of pressing a button
  render();
  save();
  replay($('timer'), 'done');
  say(`Time’s up! ${found.size} of ${answers.length} words found. Press Space to keep playing or Enter to see the words`);
}

function toggleTimer() {
  timerOn = !timerOn;
  if (!timerOn) {
    stopClock();
    timeUp = false;
  } else if (isPlaying()) startClock(TIMER_LENGTH);
  render();
  save();
  say(timerOn ? 'Timer on. 2 minutes for each puzzle' : 'Timer off');
  if (hasMouse.matches && isPlaying()) focusInput();
}

// The rest of this puzzle has no timer. The next one does.
function keepPlaying() {
  if (!timeUp || Date.now() - timeUpAt < TIME_UP_PAUSE) return;
  timeUp = false;
  render();
  save();
  say('Keep playing, no timer');
  if (hasMouse.matches) focusInput();
}

function revealWords() {
  if (!timeUp || Date.now() - timeUpAt < TIME_UP_PAUSE) return;
  timeUp = false;
  revealed = true;
  picked = [];
  render();
  answers.filter((w) => !found.has(w)).forEach((w) => drawSlot(w, true));
  save();
  $('next').focus({ preventScroll: true });
  say('Here are the words you missed. Press Enter for the next puzzle');
}

function drawTimer() {
  const button = $('timer');
  const counting = Boolean(clock) || timeUp;
  button.setAttribute('aria-pressed', timerOn);
  button.title = `Turn the timer ${timerOn ? 'off' : 'on'} (Shift + T)`;
  // SVG elements have no "hidden" property, only the attribute.
  $('timer-icon').toggleAttribute('hidden', counting);
  $('timer-text').hidden = !counting;
  const seconds = clock ? Math.max(0, Math.ceil((clock.end - Date.now()) / 1000)) : 0;
  $('timer-text').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// ---------- Celebrating a word ----------

// Longer words get more of everything. Reach and size are in tile widths.
const CELEBRATIONS = {
  3: { stars: 6, bursts: 1, reach: 0.8, size: 0.24, grow: 1.02, tilt: 0, time: 700 },
  4: { stars: 10, bursts: 1, reach: 1.2, size: 0.28, grow: 1.04, tilt: 0, time: 800 },
  5: { stars: 16, bursts: 1, reach: 1.7, size: 0.32, grow: 1.06, tilt: 1, time: 900 },
  6: { stars: 14, bursts: 2, reach: 2.4, size: 0.37, grow: 1.09, tilt: 2, time: 1050 },
  7: { stars: 18, bursts: 3, reach: 3.4, size: 0.43, grow: 1.13, tilt: 3, time: 1250 },
};
const BURST_GAP = 200; // ms between one burst and the next

// The word box pops and shoots out stars, once per burst.
function celebrate(length) {
  if (reducedMotion.matches) return;
  const party = CELEBRATIONS[length];
  const box = isDone() ? $('next') : input; // the last word swaps the box for a button
  const from = box.getBoundingClientRect(); // measured before the box starts to move
  for (let burst = 0; burst < party.bursts; burst++) {
    const delay = burst * BURST_GAP;
    const tilt = party.tilt * (burst % 2 ? 1 : -1);
    // "scale" and "rotate" stack with the shake's "transform".
    box.animate([
      { scale: 1, rotate: '0deg', easing: 'ease-out' },
      { scale: party.grow, rotate: `${tilt}deg`, offset: 0.35, easing: 'ease-in-out' },
      { scale: 1, rotate: '0deg' },
    ], { duration: burst < party.bursts - 1 ? BURST_GAP : 400, delay });
    for (let n = 0; n < party.stars; n++) shootStar(from, party, (n + Math.random()) / party.stars, delay);
  }
}

// A star flies straight out from the edge of the box, fast at first, then fades.
function shootStar(from, party, around, delay) {
  const star = $('star').content.querySelector('svg').cloneNode(true);
  const page = document.body.getBoundingClientRect();
  const face = tiles[0].offsetWidth;
  const size = party.size * face * (0.75 + Math.random() * 0.5);
  const reach = party.reach * face * (0.65 + Math.random() * 0.5);
  const x = Math.cos(around * 2 * Math.PI);
  const y = Math.sin(around * 2 * Math.PI);
  star.style.width = star.style.height = `${size}px`;
  star.style.left = `${from.left - page.left + ((1 + x) * from.width - size) / 2}px`;
  star.style.top = `${from.top - page.top + ((1 + y) * from.height - size) / 2}px`;

  const turn = (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 120);
  const frames = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const out = 1 - (1 - t) ** 3;
    frames.push({
      transform: `translate(${x * reach * out}px, ${y * reach * out}px) rotate(${turn * out}deg) scale(${Math.min(1, 0.3 + t * 3.5)})`,
      opacity: i ? Math.min(1, (1 - t) * 2.5) : 0, // hidden until it launches
    });
  }
  document.body.append(star);
  star.animate(frames, { duration: party.time * (0.85 + Math.random() * 0.3), delay, fill: 'both' }).onfinish = () => star.remove();
}

function shuffle() {
  const before = tiles.map((t) => t.offsetLeft);
  const focused = document.activeElement;
  order = newOrder(order);
  rack.replaceChildren(...order.map((i) => tiles[i]));
  if (tiles.includes(focused)) focused.focus();
  if (!reducedMotion.matches) {
    tiles.forEach((tile, i) => {
      const dx = before[i] - tile.offsetLeft;
      // "translate" stacks with the pressed state's "transform".
      if (dx) tile.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.3, 1.3, .5, 1)' });
    });
  }
  save();
}

// ---------- Holding Space for a new puzzle ----------

const HOLD_DELAY = 200; // a quick tap never shows the fill
const HOLD_TIME = 1000;
let hold = null;

// The fill is also the timer, so the new puzzle starts exactly when the button is full.
function startHold() {
  stopHold();
  hold = $('hold-fill').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { delay: HOLD_DELAY, duration: HOLD_TIME });
  hold.onfinish = newPuzzle;
}

function stopHold() {
  hold?.cancel();
  hold = null;
}

// ---------- Fitting the screen ----------

// iPhones lay the keyboard over the page and push the top off screen instead of resizing it.
// Match the page to the part that's still visible, and undo the push.
const view = window.visualViewport;

function fitView() {
  const zoomed = view.scale > 1.01; // zoomed in by hand: leave the position alone
  if (!zoomed && (window.scrollY || view.offsetTop)) window.scrollTo(0, 0);
  const height = view.height * view.scale;
  const root = document.documentElement;
  root.style.setProperty('--view-height', `${height}px`);
  root.style.setProperty('--view-top', `${zoomed ? 0 : view.offsetTop}px`);
  root.classList.toggle('short', height <= 560);
}

fitView();
view.addEventListener('resize', fitView);
view.addEventListener('scroll', fitView);

// On phones, wrap the words to the height available so the list only scrolls sideways.
new ResizeObserver(() => {
  const list = $('inventory');
  const top = list.querySelector('ul').getBoundingClientRect().top - list.getBoundingClientRect().top;
  const room = list.clientHeight - top - parseFloat(getComputedStyle(list).paddingBottom);
  $('columns').style.setProperty('--fit', Math.max(1, Math.floor(room / 26)));
}).observe($('inventory'));

// iPhones can report the old size while the keyboard is still sliding, so check again as it settles.
for (const type of ['focusin', 'focusout']) {
  document.addEventListener(type, () => [100, 350, 700].forEach((ms) => setTimeout(fitView, ms)));
}

// With the keyboard open, iPhones let a drag move the whole page. Only the word list should scroll.
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1 || view.scale > 1.01 || !e.cancelable) return; // zooming still works
  const list = $('inventory');
  const scrolls = list.scrollHeight > list.clientHeight || list.scrollWidth > list.clientWidth;
  if (!scrolls || !list.contains(e.target)) e.preventDefault();
}, { passive: false });

// ---------- Tab icon ----------

// Tab icons can't see the page's colors, so draw the logo mark with the current scheme's.
function drawIcon() {
  const mark = $('logo-mark').content.querySelector('svg').cloneNode(true);
  const scheme = getComputedStyle(document.documentElement);
  for (const name of ['--logo-light', '--logo-dark', '--logo-face']) {
    mark.style.setProperty(name, scheme.getPropertyValue(name));
  }
  $('icon').href = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(mark))}`;
}

drawIcon();
new MutationObserver(drawIcon).observe(document.documentElement, { attributeFilter: ['data-theme'] });

// ---------- Events ----------

input.addEventListener('input', () => setTyped(input.value));
$('entry').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
$('shuffle').addEventListener('click', shuffle);
$('next').addEventListener('click', newPuzzle);
$('new-puzzle').addEventListener('click', (e) => {
  // After a click or tap, let go of the button so Space shuffles instead of pressing it again.
  if (e.detail) e.currentTarget.blur();
  newPuzzle();
});

$('timer').addEventListener('mousedown', (e) => e.preventDefault()); // keeps a phone's keyboard open
$('timer').addEventListener('click', toggleTimer);
$('keep-playing').addEventListener('click', keepPlaying);
$('reveal').addEventListener('click', revealWords);

// Closing the page pauses the timer. Phones may only report the page being hidden.
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// Shift + T switches the timer, or just T when there's no word to type it in.
// Skipped on touch screens, where the on-screen keyboard's capitals can look like Shift.
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 't' || e.ctrlKey || e.metaKey || e.altKey || !hasMouse.matches) return;
  if (!e.shiftKey && isPlaying()) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // don't type it too
  stopHold();
  if (!e.repeat) toggleTimer();
});

// Between rounds, Space keeps playing and Enter shows the words, then starts the next puzzle.
document.addEventListener('keydown', (e) => {
  if (isPlaying() || (e.key !== ' ' && e.key !== 'Enter') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('button') && !e.repeat) return; // a focused button gets pressed as usual
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (timeUp) (e.key === ' ' ? keepPlaying : revealWords)();
  else if (e.key === 'Enter') newPuzzle();
});

// Clicking a tile or button leaves the cursor in the text box.
document.querySelector('.controls').addEventListener('mousedown', (e) => {
  if (e.target.closest('button')) e.preventDefault();
});

// Space shuffles, and holding it starts a new puzzle. On a focused button, it presses that button.
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ') stopHold(); // typing on means the hold wasn't meant
  if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey || !isPlaying() || e.target.closest('button')) return;
  e.preventDefault();
  if (e.repeat) return;
  shuffle();
  startHold();
});
document.addEventListener('keyup', (e) => { if (e.key === ' ') stopHold(); });
window.addEventListener('blur', stopHold);

// Typing works without clicking into the text box first.
document.addEventListener('keydown', (e) => {
  if (e.target === input || e.ctrlKey || e.metaKey || e.altKey || !isPlaying()) return;
  if (/^[a-z]$/i.test(e.key)) { setTyped(spell(picked) + e.key); focusInput(); }
  else if (e.key === 'Backspace') { picked = picked.slice(0, -1); renderWord(); focusInput(); }
  else if (e.key === 'Enter' && (e.target.classList.contains('tile') || e.target.tagName !== 'BUTTON')) submit();
  else return;
  e.preventDefault();
});

restore();
