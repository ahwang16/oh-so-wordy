'use strict';

const SAVE_KEY = 'oh-so-wordy';
const $ = (id) => document.getElementById(id);
const input = $('word');
const rack = $('rack');
const hasMouse = matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Ice cream flavors, one per puzzle in this order. Each has a block of colors in style.css.
const SCHEMES = [
  'mint-chip', 'strawberry', 'cookies-and-cream', 'blueberry', 'creamsicle', 'chocolate',
  'cotton-candy', 'pistachio', 'cherry-garcia', 'vanilla-bean', 'rainbow-sherbert', 'cookie-dough',
];

let scheme = '';    // the current flavor, empty until the first puzzle
let base = '';      // the 7-letter word the rack comes from
let answers = [];   // every word to find
let found = new Set();
let order = [];     // rack order, as indexes into base
let locked = new Set(); // places on the rack whose tiles stay put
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

// A new order that looks different and never gives the long word away. Locked tiles stay put,
// which can leave no such order. Then this returns null.
function newOrder(current) {
  const before = spell(current);
  for (let tries = 0; tries < 200; tries++) {
    const moving = shuffled(current.filter((_, place) => !locked.has(place)));
    const next = current.map((i, place) => (locked.has(place) ? i : moving.shift()));
    if (spell(next) !== before && !answers.includes(spell(next))) return next;
  }
  return null;
}

function load(word, saved) {
  base = word;
  answers = DICTIONARY.filter((w) => canMake(w, base));
  const validOrder = Array.isArray(saved?.order) && saved.order.slice().sort().join() === [...base].map((_, i) => i).join();
  drag = null;
  locked = new Set(validOrder && Array.isArray(saved.locked) ? saved.locked.filter((place) => Number.isInteger(place) && place >= 0 && place < base.length) : []);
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
    else if (left > 0) {
      startClock(Math.min(left, TIMER_LENGTH));
      if (saved?.paused) pauseClock();
    }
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

function setScheme(name) {
  scheme = SCHEMES.includes(name) ? name : SCHEMES[0];
  document.documentElement.dataset.theme = scheme;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
}

function newPuzzle() {
  stopHold();
  setScheme(SCHEMES[(SCHEMES.indexOf(scheme) + 1) % SCHEMES.length]);
  let word;
  do word = PUZZLES[Math.floor(Math.random() * PUZZLES.length)];
  while (word === base);
  load(word);
}

function save() {
  // Time left on the timer: 0 when it has run out, null when this puzzle has no timer.
  const left = timeUp ? 0 : paused || (clock ? timeLeft() : null);
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ scheme, base, found: [...found], order, locked: [...locked], timerOn, left, paused: paused > 0, revealed }));
  } catch { /* Private browsing: the game still works, it just won't be remembered. */ }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    timerOn = saved?.timerOn === true;
    if (saved) setScheme(saved.scheme);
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
    tile.addEventListener('click', (e) => {
      if (dragged && e.detail) return; // detail is 0 when the keyboard pressed it
      toggle(i);
    });
    return tile;
  });
  rack.classList.remove('sorting');
  rack.replaceChildren(...order.map((i) => tiles[i]));
  $('locks').replaceChildren(...order.map((_, place) => {
    const lock = $('lock').content.querySelector('button').cloneNode(true);
    lock.addEventListener('click', () => toggleLock(place));
    return lock;
  }));
}

function renderLocks() {
  $('locks').classList.toggle('off', !isPlaying());
  [...$('locks').children].forEach((lock, place) => {
    // While a tile is dragged, its own lock depends on whether it's in a slot.
    const isLocked = place === drag?.lockAt || (locked.has(place) && !(drag?.next && place === drag.from));
    lock.setAttribute('aria-pressed', isLocked);
    lock.setAttribute('aria-label', `Lock ${base[order[place]].toUpperCase()} in place`);
    tiles[order[place]].classList.toggle('locked', locked.has(place));
    lock.title = isLocked ? 'Unlock this letter' : 'Lock this letter in place';
  });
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
  $('resume').hidden = !paused;
  $('next').hidden = !done;
  $('new-puzzle').hidden = done;
  drawTimer();
  renderLocks();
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
const isPlaying = () => !isDone() && !timeUp && !paused;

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
let paused = 0;      // ms left on a paused clock, or 0 when it isn't paused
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
  paused = 0;
}

const timeLeft = () => Math.max(1, clock.end - Date.now());

function pauseClock() {
  const left = timeLeft();
  stopClock();
  paused = left;
}

// Nothing can be played while the clock is paused.
function togglePause() {
  if (paused) startClock(paused);
  else if (clock) {
    pauseClock();
    document.activeElement?.blur();
  } else return;
  render();
  save();
  say(paused ? 'Paused. Press Shift + P to resume' : 'Timer running');
  if (hasMouse.matches && isPlaying()) focusInput();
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
  const counting = Boolean(clock) || timeUp || paused > 0;
  button.setAttribute('aria-pressed', timerOn);
  button.title = `Turn the timer ${timerOn ? 'off' : 'on'} (Shift + T)`;
  // SVG elements have no "hidden" property, only the attribute.
  $('timer-icon').toggleAttribute('hidden', counting);
  $('timer-text').hidden = !counting;
  const seconds = Math.ceil((clock ? Math.max(0, clock.end - Date.now()) : paused) / 1000);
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

// ---------- Moving the letters ----------

// Rearrange the rack, sliding each tile over from wherever it is now.
function moveTiles(next) {
  const spot = (tile) => {
    const [x, y] = getComputedStyle(tile).translate.split(' ').map((n) => parseFloat(n) || 0);
    return { x: tile.offsetLeft + x, y: y || 0 };
  };
  const before = tiles.map(spot);
  const focused = document.activeElement;
  rack.classList.remove('sorting');
  for (const tile of tiles) {
    tile.classList.remove('dragging', 'slotted');
    tile.style.translate = '';
  }
  order = next;
  rack.replaceChildren(...order.map((i) => tiles[i]));
  if (tiles.includes(focused)) focused.focus({ preventScroll: true });
  for (const lock of $('locks').children) lock.style.removeProperty('--pull');
  renderLocks();
  if (!reducedMotion.matches) {
    tiles.forEach((tile, i) => {
      const rest = locked.has(order.indexOf(i)) ? -$('locks').offsetHeight : 0; // locked tiles sit up in their slots
      const dx = before[i].x - tile.offsetLeft;
      const dy = before[i].y - rest;
      // "translate" stacks with the pressed state's "transform".
      if (dx || dy) tile.animate([{ translate: `${dx}px ${before[i].y}px` }, { translate: `0px ${rest}px` }], { duration: 260, easing: 'cubic-bezier(.3, 1.3, .5, 1)' });
    });
  }
  save();
}

function shuffle() {
  drag = null; // moveTiles puts a tile being dragged back on the rack
  const next = newOrder(order);
  moveTiles(next || order);
  if (next) return;
  showMessage('Unlock to shuffle');
  replay($('locks'), 'shake');
}

function toggleLock(place) {
  if (!isPlaying()) return;
  drag = null;
  if (!locked.delete(place)) {
    locked.add(place);
    clickIn(place);
  }
  moveTiles(order); // slides the tile into its slot or back out
}

const DRAG_START = 6;   // px the pointer moves before a press becomes a drag
const LOCK_PULL = .5;   // how far up to pull a tile before it snaps into its slot, in tile heights
const LOCK_GIVE = .35;  // how much of that pull is left when a tile pulled down pops back out
let drag = null;        // { tile, id, x, y, from, places, next, lockAt, stuck }, where next is null until the
                        // tile moves, lockAt is the place whose slot the tile is in, or null, and stuck
                        // means it was locked and hasn't been pulled down yet
let dragged = false;    // the last press was a drag, so its click shouldn't pick the tile

// The rack with one tile moved to the open place nearest x. Other locked tiles stay where they are.
function orderWith(tile, x, places) {
  const open = order.map((_, place) => place).filter((place) => !locked.has(place) || order[place] === tile);
  const nearest = open.reduce((a, b) => (Math.abs(places[b] - x) < Math.abs(places[a] - x) ? b : a));
  const moving = open.map((place) => order[place]).filter((i) => i !== tile);
  moving.splice(open.indexOf(nearest), 0, tile);
  const next = order.slice();
  open.forEach((place, n) => { next[place] = moving[n]; });
  return next;
}

rack.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || drag?.next) return;
  dragged = false;
  drag = null;
  const tile = tiles.indexOf(e.target.closest('.tile'));
  if (tile < 0 || e.button !== 0 || !isPlaying()) return;
  drag = { tile, id: e.pointerId, x: e.clientX, y: e.clientY, from: order.indexOf(tile), places: order.map((i) => tiles[i].offsetLeft), next: null, lockAt: null, stuck: false };
});

window.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  if (!e.buttons) return endDrag(e); // let go outside the window
  const { tile, from, places } = drag;
  const el = tiles[tile];
  const pull = LOCK_PULL * el.offsetHeight;
  if (!drag.next) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START) return;
    dragged = true;
    drag.next = order;
    if (locked.has(from)) {
      drag.lockAt = from;
      drag.stuck = true;
      drag.y += pull; // as if it had just been pulled up into its slot
    }
    el.setPointerCapture(e.pointerId);
    el.getAnimations().forEach((a) => a.cancel()); // it may still be sliding from a shuffle
    el.classList.add('dragging');
    el.classList.toggle('slotted', drag.lockAt !== null);
    rack.classList.add('sorting');
  }
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  const wasIn = drag.lockAt !== null;
  const isIn = dy <= -pull * (wasIn ? LOCK_GIVE : 1);

  // A locked tile keeps its place until it's pulled down. Any other can hop from slot to slot.
  if (!isIn) drag.stuck = false;
  if (!drag.stuck) drag.next = orderWith(tile, places[from] + dx, places);
  const place = drag.next.indexOf(tile);
  const changed = isIn !== wasIn || (isIn && place !== drag.lockAt);
  drag.lockAt = isIn ? place : null;

  // It gets heavier on the way up, snaps into the slot, then only gives a little.
  const rise = $('locks').offsetHeight;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const x = isIn ? places[place] - places[from] + clamp(dx - places[place] + places[from], -30, 30) * .08 : dx;
  const y = isIn ? -rise + clamp((dy + pull) * .3, -3, rise) : dy < 0 ? (dy / pull) * rise * .6 : dy;
  const before = changed && getComputedStyle(el).translate;

  // The tiles only look moved until the drop, since moving the button itself would end the drag.
  drag.next.forEach((i, to) => {
    tiles[i].style.translate = i === tile ? `${x}px ${y}px` : `${places[to] - places[order.indexOf(i)]}px ${locked.has(to) ? -rise : 0}px`;
  });
  [...$('locks').children].forEach((lock, to) => {
    lock.style.setProperty('--pull', to === place ? clamp(-dy / pull, 0, 1) : 0);
  });
  if (!changed) return;
  el.classList.toggle('slotted', isIn);
  renderLocks();
  snap(el, before, x, y);
  if (isIn) clickIn(place);
});

// Ease over a sudden jump while the tile keeps following the pointer.
function snap(el, before, x, y) {
  if (reducedMotion.matches) return;
  const [fromX, fromY] = before.split(' ').map((n) => parseFloat(n) || 0);
  el.animate([{ translate: `${fromX - x}px ${(fromY || 0) - y}px` }, { translate: '0px 0px' }],
    { duration: 170, easing: 'cubic-bezier(.3, 1.9, .5, 1)', composite: 'add' });
}

function clickIn(place) {
  replay($('locks').children[place], 'nudge');
  navigator.vibrate?.(12); // Android only
}

function endDrag(e) {
  if (e.pointerId !== drag?.id) return;
  const { next, from, lockAt } = drag;
  drag = null;
  if (!next) return;
  if (e.type === 'pointercancel' || !isPlaying()) return moveTiles(order); // time can run out mid-drag
  locked.delete(from);
  if (lockAt !== null) locked.add(lockAt);
  moveTiles(next);
}

window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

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
$('resume').addEventListener('click', togglePause);
$('keep-playing').addEventListener('click', keepPlaying);
$('reveal').addEventListener('click', revealWords);

// Closing the page pauses the timer. Phones may only report the page being hidden.
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

// Shift + T switches the timer, or just T when there's no word to type it in.
// Skipped on touch screens, where the on-screen keyboard's capitals can look like Shift.
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 't' || e.ctrlKey || e.metaKey || e.altKey || !hasMouse.matches) return;
  if (!e.shiftKey && (isPlaying() || paused)) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // don't type it too
  stopHold();
  if (!e.repeat) toggleTimer();
});

// Shift + P pauses and resumes the timer. With no time to pause, it types a P as usual.
document.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'p' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !hasMouse.matches) return;
  if (!clock && !paused) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // don't type it too
  stopHold();
  if (!e.repeat) togglePause();
});

// Between rounds, Space keeps playing and Enter shows the words, then starts the next puzzle.
document.addEventListener('keydown', (e) => {
  if (isPlaying() || (e.key !== ' ' && e.key !== 'Enter') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('button') && !e.repeat) return; // a focused button gets pressed as usual
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (timeUp) (e.key === ' ' ? keepPlaying : revealWords)();
  else if (e.key === 'Enter' && !paused) newPuzzle();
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
