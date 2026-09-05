/* ── hero height ──
   Pins the landing section to one fixed pixel height on touch devices.

   A mobile browser shrinks its viewport when the address bar appears and grows
   it again when the bar hides -- measured on an iPhone 16e, 663px against 763.
   Every CSS viewport unit follows that on Chrome for iOS, `lvh` and `svh`
   included, even though those two exist precisely to hold still. So a hero
   sized in CSS breathes with the toolbar, and because its content is vertically
   centred, everything slides about 50px up and down as you scroll. That is the
   drift you do not see on sites that size their hero in fixed units.

   Measuring once and writing the result to a custom property takes the browser
   out of the loop. The height is deliberately *not* refreshed when only the
   height changes -- that is the toolbar, and reacting to it would reintroduce
   the very movement this removes. A width change is a real one (rotation, or a
   resized desktop window), so that does re-measure. */
/* Both dimensions come off the documentElement, never off `window`, and every
   other viewport read in this file goes through the two helpers below for the
   same reason -- an iPad in landscape is 1024x768, wide enough to run the deck,
   and a pinch there would otherwise resize the whole stage. On iOS
   `innerWidth` and `innerHeight` are the *visual* viewport -- pinch to zoom and
   `innerWidth` falls from 390 to whatever slice of the page is on screen, and a
   resize fires for every step of the gesture. Read through `window`, the width
   gate below therefore mistakes a pinch for a rotation: it re-measures, writes
   the zoomed height into --hero-h, flips data-short with it, and the hero
   collapses by a couple of hundred pixels with the whole page jumping up behind
   it. `documentElement.clientWidth/clientHeight` are the *layout* viewport.
   They ignore the pinch completely, and they still follow the address bar --
   which is fine, because that is exactly what the width gate throws away. */
const layoutW = () => document.documentElement.clientWidth;
const layoutH = () => document.documentElement.clientHeight;

const setHeroHeight = () => {
  const h = layoutH();
  document.documentElement.style.setProperty('--hero-h', h + 'px');
  /* The short-phone hero rules used to hang off a `(max-height: 700px)` media
     query, which is a trap on precisely the devices they are for: 663px with
     the address bar against 763 without straddles that threshold, so the query
     switched on and off mid-scroll. The hero grew 38px under the reader's
     thumb and every section below it moved down with it -- measured, not
     guessed. The breakpoint is now read off the same single measurement as
     --hero-h, so it holds still for exactly as long as the height does. */
  document.documentElement.toggleAttribute('data-short', h <= 700);
};

setHeroHeight();
let lastWidth = layoutW();
window.addEventListener('resize', () => {
  if (layoutW() === lastWidth) return;
  lastWidth = layoutW();
  setHeroHeight();
});
/* Rotation reports the new width before the browser has finished settling into
   it, so the measurement waits for the dust. */
window.addEventListener('orientationchange', () => setTimeout(setHeroHeight, 300));

/* ── cursor ──
   Desktop only. On a touch device there is no pointer to follow, so the ring
   and dot are hidden in CSS and the tracking loop below never starts -- an
   endless requestAnimationFrame that moves nothing is pure battery. */
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const cring = document.getElementById('cring');
  const cdot  = document.getElementById('cdot');
  let mx = 0, my = 0, rx = 0, ry = 0, started = false;

  document.addEventListener('mousemove', e => {
    mx = e.clientX; my = e.clientY;
    cdot.style.left = mx + 'px';
    cdot.style.top  = my + 'px';
    /* First movement: now that the ring and dot are under the pointer instead
       of at 0,0, the native cursor can be handed over. The ring starts from
       the same spot so it does not fly in from the corner. */
    if (!started) {
      started = true;
      rx = mx; ry = my;
      document.body.classList.add('cur-live');
    }
  });

  /* The ring trails the dot on purpose, but 0.13 let it lag far enough behind
     to read as a second, separate object. 0.3 keeps the softness while staying
     with the pointer. Reduced-motion pins it to the dot outright. */
  const ease = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.3;

  (function tick() {
    rx += (mx - rx) * ease;
    ry += (my - ry) * ease;
    cring.style.left = rx + 'px';
    cring.style.top  = ry + 'px';
    requestAnimationFrame(tick);
  })();

  /* Delegated rather than a listener per element. Cards nest clickable things
     inside clickable things -- .proj wraps its own open button: with
     mouseenter/mouseleave per element, stepping between the two fired
     mouseleave and shrank the ring even though the pointer had not left
     anything clickable. closest() asks "am I inside anything clickable", which
     stays true across nested elements. */
  const HOT = 'a,button,.proj,.role,.think-item,.termrow';

  document.addEventListener('mouseover', e => {
    const hot = e.target instanceof Element && e.target.closest(HOT);
    document.body.classList.toggle('hovering', !!hot);
  });
  /* Pointer off the document entirely -- no mouseover follows to reset it. */
  document.addEventListener('mouseleave', () => document.body.classList.remove('hovering'));
}

/* ── direction: paper / field ──
   A cross-fade on a whole-page palette swap looks like a bug, so the switch is
   instant. The label names the mode you are in; the glyph is what you get by
   pressing it. */
const root     = document.documentElement;
const themeBtn = document.getElementById('theme-btn');
const dirLabel = document.getElementById('dir-label');

const paintDir = () => {
  dirLabel.textContent = root.getAttribute('data-theme') === 'dark' ? 'Field ☀' : 'Paper ☾';
};
paintDir();

/* Remembered, because the site is more than one document now: pick dark on the
   homepage, open a project, and an unremembered choice would be back to light
   on arrival. The matching boot script in every <head> applies it before the
   first paint -- setting it from here would show a frame of the wrong palette. */
themeBtn.addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') === 'dark';
  const next = dark ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try { localStorage.setItem('theme', next); } catch (err) { /* private mode */ }
  paintDir();
});

/* ── hero: typewriter role word ──
   The plate is a fixed 330x50 on purpose -- the old crossfade made the line jump
   on every swap. A single self-rescheduling setTimeout rather than setInterval,
   because the delay differs per phase. Deleting is ~1.7x faster than typing: a
   human backspaces faster than they type, and an even speed feels like a
   loading bar. */
const WORDS = ['Engineering student', 'Software developer', 'SDK maintainer',
               'Prototype builder', 'Support engineer'];
const rotw = document.getElementById('rotw');

if (rotw) {
  let w = 0, typed = WORDS[0].length, phase = 'hold', timer = 0;

  const render = () => { rotw.textContent = WORDS[w].slice(0, typed); };

  const step = () => {
    const word = WORDS[w];
    if (phase === 'type') {
      if (typed < word.length) { typed++; render(); timer = setTimeout(step, 52); }
      else { phase = 'hold'; timer = setTimeout(step, 1900); }
    } else if (phase === 'hold') {
      phase = 'del'; timer = setTimeout(step, 34);
    } else {
      if (typed > 0) { typed--; render(); timer = setTimeout(step, 30); }
      else { w = (w + 1) % WORDS.length; phase = 'type'; timer = setTimeout(step, 320); }
    }
  };

  /* Starts already holding the first complete word, so the page never opens
     mid-word. */
  render();
  timer = setTimeout(step, 1900);
  window.addEventListener('pagehide', () => clearTimeout(timer));
}

/* ── terminal timeline ──
   Rows are real <button>s with aria-pressed, so Tab, Enter and screen readers
   work for free, and the output block is aria-live so a year change is
   announced. On top of that the panel owns the arrow keys while any part of it
   is in the viewport. */
const LOG = {
  2017: {
    head: 'Self-taught web development begins',
    body: 'HTML, CSS and the first small sites — a basic calculator in HTML among them. Curiosity before curriculum.',
    meta: 'stack: html · css · ftp'
  },
  2022: {
    head: 'Twikey — first professional front-end work',
    body: 'Front-end components in HTML, CSS and Angular, including the public pricing page. A full summer of restaurant service at Van der Valk Nazareth in parallel.',
    meta: 'stack: angular · css   ref: twikey, van der valk'
  },
  2023: {
    head: 'API and SDK work in production',
    body: 'Client SDK libraries in Java, Python and PHP maintained and released for enterprise integrators; integration guides and API documentation written alongside.',
    meta: 'stack: java · python · php'
  },
  2024: {
    head: 'Teaching and maintenance in parallel',
    body: 'Swimming instructor for children aged five to seven while continuing SDK maintenance and developer support — the same explanation problem at two very different scales.',
    meta: 'skills: pedagogy · support · release hygiene'
  },
  2025: {
    head: 'Ghent University · Dinasport · local AI',
    body: 'Started BSc Engineering Sciences at Ghent University. Took on the digital presence of several sports brands at Dinasport, and began self-directed work with local models through Ollama.',
    meta: 'stack: odoo · python · ollama'
  },
  2026: {
    head: "Ufora Planner · open to what's next",
    body: 'First year of Engineering Sciences under way, four years of shipped software behind it. Built the Ufora Planner to scrape UGent announcements into a usable schedule. Open to student jobs, internships and collaborations.',
    meta: 'status: open   loc: ghent, belgium'
  }
};
const YEARS = [2017, 2022, 2023, 2024, 2025, 2026];

(function terminal() {
  const term = document.getElementById('term');
  if (!term) return;

  const rows  = [...term.querySelectorAll('.termrow')];
  const ticks = [...document.querySelectorAll('.spine .tick')];
  const puck  = document.getElementById('spine-puck');
  const reach = document.getElementById('spine-reach');
  const out   = {
    cmd:  document.getElementById('out-cmd'),
    head: document.getElementById('out-head'),
    body: document.getElementById('out-body'),
    meta: document.getElementById('out-meta')
  };
  const bigYr = document.getElementById('spine-yr');
  const cap   = document.getElementById('spine-cap');

  let year = 2026;

  function paint() {
    const entry = LOG[year];
    /* Output swaps instantly. A fade there felt like a page transition and
       broke the illusion of a command completing. */
    out.cmd.textContent  = '$ cat ' + year + '.log';
    out.head.textContent = entry.head;
    out.body.textContent = entry.body;
    out.meta.textContent = entry.meta;

    rows.forEach(r => r.setAttribute('aria-pressed', String(+r.dataset.year === year)));
    ticks.forEach(t => t.setAttribute('data-on', String(+t.dataset.year === year)));

    const top = (YEARS.indexOf(year) / (YEARS.length - 1)) * 100 + '%';
    if (puck)  puck.style.top  = top;
    if (reach) reach.style.top = top;
    if (bigYr) bigYr.textContent = String(year);
    /* One count, not two. "year 10 · 9 yrs in" side by side read as a bug. */
    if (cap) cap.textContent = year === 2017 ? 'where it starts' : (year - 2017) + ' years in';
  }

  function select(next) {
    if (next === year || !LOG[next]) return;
    year = next;
    paint();
  }

  rows.forEach(r => r.addEventListener('click', () => select(+r.dataset.year)));

  window.addEventListener('keydown', e => {
    /* Typing targets are always skipped first. */
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;

    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;

    /* A cheap rect test at keydown time. An IntersectionObserver at threshold
       0.35 was wrong: on a laptop the panel is readable long before 35% of it is
       on screen, so the keys advertised in the prompt line did nothing. */
    const r = term.getBoundingClientRect();
    if (r.bottom < 0 || r.top > layoutH()) return;

    /* Clamps at both ends -- a list that wraps makes the user lose their place. */
    const i = YEARS.indexOf(year);
    const next = YEARS[Math.min(YEARS.length - 1, Math.max(0, i + d))];
    if (next === year) return;

    e.preventDefault();   /* only when a step is actually consumed */
    select(next);
  });

  paint();
})();

/* ── projects: note under the heading ── */
(function handNote() {
  const note = document.getElementById('hand-note');
  const cards = document.querySelectorAll('.hand > .proj');
  if (!note || !cards.length) return;
  const fanned = document.documentElement.getAttribute('data-projects') === 'hand';
  note.textContent = fanned
    ? 'A hand of ' + cards.length + ' — hover to draw one'
    : cards.length + ' selected projects — open one for the whole story';
})();

/* ── projects: fanning deck ──
   Cards wait offstage on a ring below the stage. As the section is pinned,
   scroll deals them into an arc one by one; the already-placed cards shift
   aside to keep the fan centred. Falls back to the plain grid on narrow or
   short viewports, and when reduced motion is requested. */
(function deck() {
  const track = document.getElementById('deck-track');
  const stage = document.getElementById('deck-stage');
  if (!track || !stage) return;

  const cards = [...stage.querySelectorAll('.proj')];
  const n     = cards.length;
  if (!n) return;

  const fill    = document.getElementById('deck-fill');
  const counter = document.getElementById('deck-i');
  const total   = document.getElementById('deck-n');
  if (total) total.textContent = String(n).padStart(2, '0');

  const wide   = window.matchMedia('(min-width: 1024px) and (min-height: 700px)');
  const calmMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  const RADIUS   = 920;   // arc pivot distance below the card centre
  const MAX_STEP = 13;    // degrees between neighbouring cards
  const CARD_W   = 330;
  const LEAD     = 0.03;  // scroll held before the first card is dealt
  /* How far card 1 is already dealt when the pin starts. 1, not a fraction:
     at anything less the first card sits mid-flight -- a degree of rotation
     and a few pixels low -- which reads as a card that was left crooked
     rather than one waiting to be dealt from. */
  const HEAD     = 1;
  const TAIL     = 0.06;  // scroll held with the full fan on screen
  /* Viewport heights of scroll per card. Was 0.58, which with six cards meant
     three and a half screens of scrolling to get past one section -- the deal
     stopped being a flourish and became a toll. 0.26 keeps every card its own
     distinct beat while cutting the whole section to well under half. */
  const PER_CARD = 0.26;

  /* How much of the deal is spent on the run-up, before the stage pins. See
     measure() -- it is a slice of the distance the stage travels from the
     bottom of the screen to its pinned position. */
  const RUNUP = 0.72;
  let on = false, step = MAX_STEP, cardH = 420, stickyTop = 78, pre = 0, raf = 0;
  const hov = cards.map(() => 0);   // eased hover amount per card

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease  = t => 1 - Math.pow(1 - t, 3);

  cards.forEach((c, i) => { c.style.zIndex = i + 1; });

  /* ── hover, hit-tested against geometry that never moves ──
     mouseenter/mouseleave on the card itself cannot work here, because hovering
     is what straightens the card: the rotation carries the paper out from under
     the pointer, mouseleave fires, the card tilts back onto the pointer, and it
     oscillates. Same feedback loop the lift used to have.

     So the pointer is tracked on the stage and tested in JS against the union of
     the card's two resting shapes -- tilted in the fan, and upright under the
     pointer. Neither depends on whether the card is currently hovered, so the
     hit area is fixed: entering it straightens the card, and the newly covered
     ground is already inside the area, so nothing can chase itself. */
  let px = 0, py = 0, over = false;
  let box = null;          // the cards' shared untransformed layout box

  stage.addEventListener('pointermove', e => {
    px = e.clientX; py = e.clientY; over = true; schedule();
  });
  stage.addEventListener('pointerleave', () => { over = false; schedule(); });

  /* All six cards share one left/top and one set of margins; the arc offset is
     added on top per card. This is the centre of that shared, unoffset box. */
  function cardBox() {
    const sr = stage.getBoundingClientRect();
    const c0 = cards[0];
    return {
      cx: sr.left + stage.clientLeft + c0.offsetLeft + c0.offsetWidth  / 2,
      cy: sr.top  + stage.clientTop  + c0.offsetTop  + c0.offsetHeight / 2,
      hw: c0.offsetWidth  / 2,
      hh: c0.offsetHeight / 2
    };
  }

  /* Is the point inside a card of this size, centred at (cx, cy) and turned
     `ang` degrees? Un-rotate the point rather than the rectangle. */
  function inQuad(x, y, cx, cy, hw, hh, ang) {
    const r = -ang * Math.PI / 180;
    const c = Math.cos(r), s = Math.sin(r);
    const vx = x - cx, vy = y - cy;
    return Math.abs(vx * c - vy * s) <= hw && Math.abs(vx * s + vy * c) <= hh;
  }

  /* Where the arc puts a card turned `ang` degrees: the offset that reproduces
     a rotation about a pivot RADIUS below the card, as a plain translation. */
  const arcX = ang => RADIUS * Math.sin(ang * Math.PI / 180);
  const arcY = ang => RADIUS * (1 - Math.cos(ang * Math.PI / 180));

  function measure() {
    const stageH = Math.min(layoutH() - 88, 780);

    /* The deck runs full-bleed so the fan has room to open. The track is not
       centred in the viewport -- it sits to the right of the section's 130px
       label column -- so the bleed is measured from the track's actual left
       edge rather than assumed symmetric. Splitting one centred bleed across
       both sides overhangs the right edge by exactly the label column. */
    const viewW = document.documentElement.clientWidth;
    const left  = track.getBoundingClientRect().left;
    stage.style.setProperty('--bleed', Math.max(0, left) + 'px');
    stage.style.setProperty('--stage-w', viewW + 'px');
    const avail = viewW / 2 - 24;

    // widest fan that still fits: the outer cards are rotated, so their
    // footprint is wider and taller than the card itself
    const rad = a => a * Math.PI / 180;
    step = MAX_STEP;
    let drop = 0;
    for (; step > 1; step -= 0.25) {
      const A = (n - 1) / 2 * step;
      drop = RADIUS * (1 - Math.cos(rad(A)));
      const h = clamp(stageH - drop - 60, 320, 372);
      const reach = RADIUS * Math.sin(rad(A))
                  + (CARD_W * Math.cos(rad(A)) + h * Math.sin(rad(A))) / 2;
      if (reach <= avail) break;
    }
    cardH = clamp(stageH - drop - 60, 320, 372);

    stage.style.setProperty('--stage-h', stageH + 'px');
    stage.style.setProperty('--card-w', CARD_W + 'px');
    stage.style.setProperty('--card-h', cardH + 'px');
    stage.style.setProperty('--shift', (drop / 2 + 10) + 'px');
    stickyTop = parseFloat(getComputedStyle(stage).top) || 0;

    /* The deal used to start at the pin, which is the worst possible moment for
       it: by then the section above has been gone for a screen and a half, the
       stage is stuck to the top of the window and the one card standing in it
       reads as the last thing on the page. So part of the deal is spent on the
       run-up -- the stretch where the stage is still rising from the bottom of
       the screen towards its pinned position, which is exactly when the section
       above is leaving. Two cards are already out by the time it pins, which is
       what tells you the page has not ended.
       The run-up is taken out of the pinned length rather than added to the
       front, so the whole section still costs the same amount of scrolling. */
    pre = Math.max(0, Math.round((layoutH() - stickyTop) * RUNUP));
    const budget = n * PER_CARD * layoutH();
    track.style.height = (stageH + Math.max(stageH * 0.5, budget - pre)) + 'px';
  }

  function frame() {
    raf = 0;
    /* The stage is sticky: it stops moving once pinned, but it does move on the
       way in and out, so the box is re-read every frame rather than cached
       across scroll. It is one getBoundingClientRect. */
    box = cardBox();
    const r      = track.getBoundingClientRect();
    /* `pre` extends the run backwards past the pin: progress is already moving
       while the stage climbs the screen, and reaches 1 at the same place it
       always did, the bottom of the track. */
    const travel = track.offsetHeight - stage.offsetHeight + pre;
    const raw    = travel > 0 ? clamp((stickyTop - r.top + pre) / travel, 0, 1) : 0;
    const p      = clamp((raw - LEAD) / (1 - LEAD - TAIL), 0, 1);

    // continuous "cards dealt so far"; starts at 1 so card one sits square
    const active  = HEAD + p * (n - HEAD);
    const centre  = (clamp(active, 1, n) - 1) / 2;
    const cur     = clamp(Math.round(active) - 1, 0, n - 1);
    let   moving  = false;

    /* Which card the pointer is on, decided before anything is written this
       frame, and decided from geometry that hovering does not change: the union
       of where the card lies in the fan and where it lies squared up. Both
       shapes share the card's centre, so the area is fixed -- pointing at a
       card straightens it, and the ground the straightening uncovers is already
       inside the area, so it can never chase itself off the pointer.
       Highest index first: that is the top of the fan. A card still being dealt
       cannot be picked up. */
    let hot = -1;
    if (over) {
      for (let i = n - 1; i >= 0; i--) {
        if (active - i < 1) continue;
        const a  = (i - centre) * step;
        const cx = box.cx + arcX(a), cy = box.cy + arcY(a);
        if (inQuad(px, py, cx, cy, box.hw, box.hh, a) ||
            inQuad(px, py, cx, cy, box.hw, box.hh, 0)) { hot = i; break; }
      }
    }

    /* Ease every card's hover amount first, because the dimming of the rest of
       the fan is measured against whichever card is furthest into its hover --
       reading that mid-write would dim each card against a half-updated total. */
    let lead = 0;
    for (let i = 0; i < n; i++) {
      hov[i] += ((i === hot ? 1 : 0) - hov[i]) * 0.16;
      if (hov[i] > 0.002 || i === hot) moving = true;
      if (hov[i] > lead) lead = hov[i];
    }

    cards.forEach((c, i) => {
      const t = clamp(active - i, 0, 1);
      const e = ease(t);
      const h = i === hot;

      /* Two angles, not one. `arc` is where the card lies in the fan and never
         responds to the pointer; only the angle it is drawn at does. Hovering
         therefore takes the tilt out of the card and nothing else -- no lift,
         no shift, no growth, because any movement of the paper is movement of
         the thing being pointed at. */
      const arc = (i - centre) * step + (1 - e) * 14;
      c.style.setProperty('--px', arcX(arc).toFixed(2) + 'px');
      c.style.setProperty('--py', arcY(arc).toFixed(2) + 'px');
      c.style.setProperty('--a',  (arc * (1 - hov[i])).toFixed(2) + 'deg');
      c.style.setProperty('--ty', ((1 - e) * (cardH * 1.25)) + 'px');
      c.style.setProperty('--sc', (0.94 + 0.06 * e).toFixed(4));
      const op = clamp(t * 2.5, 0, 1);
      c.style.setProperty('--op', op.toFixed(3));
      /* The rest of the fan steps back so the card under the pointer is the one
         you are reading. Driven off the same eased amount as the rotation, so
         the two never disagree, and expressed as a difference from the leading
         card -- the hovered card's own dim stays exactly 1. */
      c.style.setProperty('--dim', (1 - 0.55 * clamp(lead - hov[i], 0, 1)).toFixed(3));
      /* An undealt card is transparent but still there: it keeps taking pointer
         events and keyboard focus, including the button inside it. visibility
         takes it out of both until it is actually on the stage. */
      c.style.visibility = op < 0.05 ? 'hidden' : '';
      c.style.zIndex = h ? 100 : i + 1;
      c.classList.toggle('is-hot', h);
      c.classList.toggle('is-cur', i === cur);
    });

    if (fill)    fill.style.width = (p * 100).toFixed(2) + '%';
    if (counter) counter.textContent = String(cur + 1).padStart(2, '0');

    if (moving) schedule();   // keep easing hover after scrolling stops
  }

  /* The `on` guard is the whole point of this function having a body. The two
     pointer listeners below the fan are registered once and never removed --
     unlike scroll and resize, which enable()/disable() add and take away -- so
     on a phone, where the deck never runs, a finger landing anywhere on the
     stage still reached schedule(). One frame() then ran against a track that
     has no .deck-on: travel comes out at zero, progress at zero, `active` at
     one, and every card but the first is written `visibility: hidden` and left
     that way, because disable() had already run and nothing clears it again.
     That is the phone bug where the project cards under the first disappear
     when you drag one -- diagnosed 2026-09-05 from a ?diag screenshot reading
     `deck-on no` beside `2:VIS(inline)`. */
  function schedule() { if (on && !raf) raf = requestAnimationFrame(frame); }

  function enable() {
    if (on) return;
    on = true;
    track.classList.add('deck-on');
    stage.classList.add('deck-on');
    measure();
    frame();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize);
  }

  function disable() {
    if (!on) return;
    on = false;
    /* A frame already queued would land after the cleanup below and write the
       fan's transforms and visibility straight back onto cards that are no
       longer in a fan. */
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    track.classList.remove('deck-on');
    stage.classList.remove('deck-on');
    track.style.height = '';
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', onResize);
    cards.forEach((c, i) => {
      ['--a', '--px', '--py', '--ty', '--sc', '--op', '--dim'].forEach(v => c.style.removeProperty(v));
      c.style.visibility = '';
      hov[i] = 0;   // or a half-faded hover rides across the breakpoint
      c.classList.remove('is-cur', 'is-hot');
    });
  }

  function onResize() { measure(); box = null; schedule(); }
  /* The fan does not exist under data-projects="hand" (that is the CSS fan) and
     is skipped outright when reduced motion is asked for. */
  function sync() {
    const fanned = document.documentElement.getAttribute('data-projects') === 'hand';
    (wide.matches && !calmMQ.matches && !fanned) ? enable() : disable();
  }

  wide.addEventListener('change', sync);
  calmMQ.addEventListener('change', sync);
  sync();
})();

/* ── projects: dossier panel ──
   A card is a door. Clicking one flies it out of the fan to upright on the left
   and wipes the long-form dossier in beside it.

   The flight is a FLIP off the card's *live* transform, which matters: a card in
   the fan is rotated about a pivot 900-odd pixels below itself, so the naive
   rect-to-rect tween swings it through half the viewport. The source matrix is
   re-expressed about the card's own centre first (see centreMatrix), which turns
   the same visual start into a plain slide-and-straighten.

   A clone flies, not the card itself: the deck's rAF loop owns the original's
   transform and would fight anything written on top of it.

   The long form is not in this document. Each project is a real page at
   /projects/<slug>/ -- its own title, its own meta, indexable and shareable --
   and the card's full-card link points straight at it, so a middle click, a
   cmd-click and a visitor without JavaScript all get that page. A plain left
   click is intercepted instead: the dossier article is fetched out of that same
   page, the URL is pushed, and the overlay opens exactly as it always did. One
   copy of the text, two ways to read it. */
(function dossier() {
  const layer = document.getElementById('dsr-layer');
  const sheet = document.getElementById('dsr-sheet');
  const panel = document.getElementById('dsr-panel');
  const wrap  = document.getElementById('dsr-cardwrap');
  const note  = document.getElementById('dsr-rail-note');
  const scrim = document.getElementById('dsr-scrim');
  const shut  = document.getElementById('dsr-close');
  const cards = [...document.querySelectorAll('.proj[data-href]')];
  if (!layer || !cards.length) return;

  const calmMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wideMQ = window.matchMedia('(min-width: 1024px) and (min-height: 700px)');
  const RAIL_ID = 'dsr-rail-heading';
  /* One duration and one curve for both directions. The exit windows in
     style.css are measured against this number -- change it here and they have
     to move with it. */
  const FLIGHT = 620;
  const FLIGHT_EASE = 'cubic-bezier(.2,.8,.25,1)';
  /* On the way out the dossier is cleared first and the card only then starts
     home. Overlapping the two -- which a strict time-reverse of the opening
     does -- has the card cross a page of text that is still being read. */
  const CLEAR = 180;

  let open = null;     // the card whose dossier is showing
  let flier = null;    // the clone in flight, or parked in the rail
  let opener = null;   // the button to hand focus back to
  let anim = null;
  /* Bumped by every open and every close. Both animations finish
     asynchronously, so a card clicked while the previous one is still flying
     home would otherwise be torn down by the outgoing close's callback landing
     a moment later. Each callback checks that its own generation is still the
     current one before touching anything. */
  let gen = 0;
  /* Whether the history entry we are sitting on is a dossier entry. Set when we
     push one and when a forward navigation lands us back on one; it decides
     whether closing walks history back or just takes the panel down. */
  let atDossier = false;
  const baseTitle = document.title;
  /* The page does not move while a dossier is open -- it is behind a scrim, at
     the offset the reader left it at -- so the browser must not restore a
     scroll position when we walk that history entry back. It otherwise does,
     and it restores the entry's *recorded* offset: measured on 2026-09-05,
     closing from the fan at 3631 put the page back at 2692, a 939px jump on a
     page that never scrolled. Manual only for as long as a dossier is open;
     everywhere else the browser's own restoration is what you want. */
  const restore = 'scrollRestoration' in history ? history.scrollRestoration : null;

  /* One fetch per project for the life of the page. The parsed article is kept,
     not the text: the parse is the expensive half and it only has to happen
     once. A failed fetch drops its entry so the next attempt is a real one
     rather than a cached refusal. */
  const dossiers = new Map();
  function load(url) {
    let job = dossiers.get(url);
    if (!job) {
      job = fetch(url, { credentials: 'same-origin' })
        .then(r => { if (!r.ok) throw new Error(url + ': ' + r.status); return r.text(); })
        .then(t => new DOMParser().parseFromString(t, 'text/html').querySelector('.dsr'))
        .then(a => { if (!a) throw new Error(url + ': no .dsr in that page'); return a; })
        .catch(err => { dossiers.delete(url); throw err; });
      dossiers.set(url, job);
    }
    return job;
  }

  /* The computed transform is measured about transform-origin; the same visual
     placement expressed about the element's centre is what we can safely tween
     to identity. Returns the centre-origin equivalent as its parts. */
  function centreMatrix(el, w, h) {
    const cs = getComputedStyle(el);
    const m  = new DOMMatrixReadOnly(cs.transform === 'none' ? '' : cs.transform);
    const o  = cs.transformOrigin.split(' ').map(parseFloat);
    const ox = o[0] || 0, oy = o[1] || 0;
    const vx = w / 2 - ox, vy = h / 2 - oy;
    return {
      dx: ox + (m.a * vx + m.c * vy + m.e) - w / 2,
      dy: oy + (m.b * vx + m.d * vy + m.f) - h / 2,
      rot: Math.atan2(m.b, m.a) * 180 / Math.PI,
      sc: Math.hypot(m.a, m.b) || 1
    };
  }

  /* offsetLeft/Top are measured from the offset parent's padding edge, so the
     untransformed box is recoverable even while the card is mid-rotation --
     getBoundingClientRect on a rotated card gives its bounding box, not this. */
  function layoutRect(el) {
    const op = el.offsetParent || document.body;
    const r  = op.getBoundingClientRect();
    return {
      x: r.left + op.clientLeft + el.offsetLeft,
      y: r.top  + op.clientTop  + el.offsetTop,
      w: el.offsetWidth,
      h: el.offsetHeight
    };
  }

  /* The lock goes on <body>, not on <html>, and that is not interchangeable.
     Overflow on the body still propagates to the viewport and stops the page
     scrolling -- but hiding it on the root takes the root's scroll container
     away, and `position: sticky` needs one. The deck stage is sticky. Measured
     on 2026-09-05: locking the root moved the pinned stage from -47px to
     -1340px with the scroll offset unchanged, so every reading of where the
     card belongs came back over a thousand pixels too high and the card flew
     off the top of the screen instead of home. Locking the body leaves it at
     -47px.

     Narrow is the other half of the story, and overflow alone is not enough
     there. A mobile browser whose scroll container stops being scrollable is
     entitled to clamp its offset, and iOS does: open a dossier four thousand
     pixels down the page, close it, and the page is back at the top with the
     projects nowhere in sight. So on narrow the body is pinned outright at
     minus the current offset -- the standard fix -- and the offset is put back
     by hand on the way out. That cannot be used on wide: pinning the body
     moves every layout coordinate the flight is measured against. Narrow does
     not fly, so the two never meet. */
  let locked = false, pinned = false, lockY = 0;
  function lock() {
    pinned = !wideMQ.matches;
    if (pinned) {
      lockY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.insetInline = '0';
      document.body.style.top = -lockY + 'px';
    }
    document.body.style.overflow = 'hidden';
    locked = true;
  }
  function unlock() {
    if (!locked) return;
    document.body.style.overflow = '';
    if (pinned) {
      document.body.style.position = '';
      document.body.style.insetInline = '';
      document.body.style.top = '';
      /* Instantly, and not through the smooth scrolling the rest of the page
         uses: this is not a journey, it is putting back what was taken. */
      const behaviour = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, lockY);
      document.documentElement.style.scrollBehavior = behaviour;
      pinned = false;
    }
    locked = false;
  }

  /* The rail is built from the card and is up before the first frame; the panel
     waits on the network. In practice it is already there -- the fetch is warmed
     on hover, on focus and on pointerdown, all of which beat the click -- and
     when it is not, the flight is not held up for it. `g` is the generation the
     open belongs to: a response that lands after another dossier has opened, or
     after this one has closed, writes nothing. */
  function fill(card, g) {
    const url = card.dataset.href;
    panel.replaceChildren();
    panel.scrollTop = 0;
    load(url).then(article => {
      if (g !== gen) return;
      panel.replaceChildren(document.importNode(article, true));
      panel.scrollTop = 0;
    }).catch(err => {
      console.warn('dossier failed to load:', err);
      if (g !== gen) return;
      const p = document.createElement('p');
      p.className = 'dsr-lead';
      p.append('This one did not load. ');
      const a = document.createElement('a');
      a.href = url;
      a.textContent = 'Open it as its own page';
      p.append(a, '.');
      panel.replaceChildren(p);
    });

    const idx  = cards.indexOf(card) + 1;
    const kind = card.querySelector('.proj-meta span')?.textContent || '';
    const name = card.querySelector('h3')?.textContent || '';
    note.replaceChildren();
    const meta = document.createElement('div');
    meta.className = 'dsr-rail-idx';
    meta.innerHTML = '<b>' + String(idx).padStart(2, '0') + '</b> / '
                   + String(cards.length).padStart(2, '0');
    const title = document.createElement('h2');
    title.className = 'dsr-rail-title';
    title.id = RAIL_ID;
    title.textContent = name;
    note.append(meta, title);
    sheet.setAttribute('aria-labelledby', RAIL_ID);
    // The kind is already on the card in the rail; on narrow the card is gone,
    // so it rides along with the heading instead.
    meta.append(document.createTextNode('  ·  ' + kind));
    /* The URL now names a project, so the title has to as well -- a shared or
       bookmarked link otherwise says "engineering student" and nothing more. */
    document.title = name + ' — Nathan Serry';
  }

  function openCard(card, push = true) {
    if (open) return;
    const g = ++gen;
    open = card;
    opener = card.querySelector('.proj-open');

    /* The dossier gets the URL of the page it was fetched from, so reloading
       here lands on that page and the back button is the way out. Pushed before
       anything is measured: it changes no layout and no scroll position. */
    if (push) {
      try {
        if (restore) history.scrollRestoration = 'manual';
        history.pushState({ dsr: card.dataset.href }, '', card.dataset.href);
        atDossier = true;
      } catch (err) { atDossier = false; }   // file://, and nothing else
    } else {
      atDossier = true;   // a forward navigation put us back on that entry
      if (restore) history.scrollRestoration = 'manual';
    }

    // A close still in flight leaves its clone on the layer; clear it before
    // adding another, or the two stack up.
    if (anim) { anim.cancel(); anim = null; }
    layer.querySelectorAll('.dsr-flier').forEach(f => f.remove());
    cards.forEach(c => c.classList.remove('is-flown'));

    /* Lock first, then measure. Taking the scrollbar away nudges the viewport
       width, so a rect read before the lock and a rect read after it disagree
       by half a scrollbar -- and the flight would start half a scrollbar off
       the card it is supposed to be lifting. */
    lock();
    const from = layoutRect(card);
    const src  = centreMatrix(card, from.w, from.h);
    const fly  = wideMQ.matches && !calmMQ.matches;

    layer.style.setProperty('--dsr-cw', from.w + 'px');
    layer.style.setProperty('--dsr-ch', from.h + 'px');

    fill(card, g);
    layer.hidden = false;
    card.classList.add('is-flown');

    if (fly) {
      const to = wrap.getBoundingClientRect();
      flier = makeFlier(card);
      flier.style.cssText = 'left:' + from.x + 'px;top:' + from.y + 'px;'
                          + 'width:' + from.w + 'px;height:' + from.h + 'px;';
      layer.append(flier);
      anim = flier.animate([
        { transform: 'translate(' + src.dx + 'px,' + src.dy + 'px) rotate('
                   + src.rot + 'deg) scale(' + src.sc + ')' },
        { transform: 'translate(' + (to.left - from.x) + 'px,'
                   + (to.top - from.y) + 'px)' }
      ], { duration: FLIGHT, easing: FLIGHT_EASE, fill: 'both' });
      anim.finished.then(() => { if (g === gen) park(); }).catch(() => {});
    } else {
      flier = makeFlier(card);
      park();
    }

    requestAnimationFrame(() => {
      layer.classList.add('is-open');
      layer.classList.add('is-ready');
    });

    sheet.focus({ preventScroll: true });
    document.addEventListener('keydown', onKey, true);
  }

  /* The clone that flies. Its hover label is rewritten on the way out: parked in
     the rail the card is the way back, not a second way in. */
  function makeFlier(card) {
    const f = card.cloneNode(true);
    f.classList.add('dsr-flier');
    f.removeAttribute('id');
    /* The door comes off the copy. On the original it is an <a> covering the
       whole card, and the clone flies at z-index 950 with nothing over it -- so
       a second click during the 620ms out or the 800ms home would follow the
       href and navigate away, losing the overlay and the scroll position
       instead of doing nothing. Parked in the rail the wrap's own handler is
       what closes, and CSS hides this link there anyway; in flight there is
       nothing it should ever do. It was a <button type="button"> before the
       project pages existed, which is why this did not need saying. */
    f.querySelector('.proj-open')?.remove();
    const label = f.querySelector('.proj-open-label');
    if (label) label.innerHTML = '<b>\u2190</b> Close';
    return f;
  }

  /* Hand the flown card over to the rail: from here it is laid out by the sheet,
     so a resize while the dossier is open just works. */
  function park() {
    if (!flier) return;
    if (anim) { anim.cancel(); anim = null; }
    flier.style.cssText = '';
    flier.classList.add('is-parked');
    wrap.replaceChildren(flier);
  }

  function closeCard() {
    if (!open) return;
    const card = open;
    const g = ++gen;
    open = null;
    document.title = baseTitle;
    document.removeEventListener('keydown', onKey, true);
    /* An outbound flight still in the air would otherwise keep running
       alongside the return one -- two animations on the same clone, the older
       of them winning. Closing within the 620ms it takes to open is an easy
       thing for a visitor to do. */
    if (anim) { anim.cancel(); anim = null; }

    /* !pinned as well: a rotation from narrow to wide with the dossier open
       would otherwise fly the card home against a body that is still pinned,
       and every coordinate it lands on would be off by the scroll offset. */
    const fly = wideMQ.matches && !calmMQ.matches && !pinned && flier && flier.isConnected;
    const done = () => {
      if (g !== gen) return;   // a new dossier opened while this one flew home
      if (restore) history.scrollRestoration = restore;
      unlock();                // before the layer goes, never after
      layer.hidden = true;
      layer.classList.remove('is-open', 'is-ready');
      wrap.replaceChildren();
      panel.replaceChildren();
      if (flier) { flier.remove(); flier = null; }
      card.classList.remove('is-flown');
      if (opener) opener.focus({ preventScroll: true });
      opener = null;
    };

    if (!fly) return done();

    // Back the way it came: read the card's live position again, because the
    // fan may have been re-measured (a resize) while the dossier was open.
    const to  = layoutRect(card);
    const dst = centreMatrix(card, to.w, to.h);
    const now = flier.getBoundingClientRect();
    flier.style.cssText = 'left:' + now.left + 'px;top:' + now.top + 'px;'
                        + 'width:' + to.w + 'px;height:' + to.h + 'px;';
    flier.classList.remove('is-parked');
    layer.append(flier);

    /* Both classes drop at once and the dossier clears over CLEAR ms; the card's
       animation is delayed by the same amount, so it only sets off once there
       is nothing left for it to fly across. Same duration and curve as the
       outbound flight -- a time-reversed easing would be the literal inverse
       but would have the card accelerate into the fan and stop dead, which
       reads as a crash rather than a landing. */
    layer.classList.remove('is-ready', 'is-open');

    anim = flier.animate([
      { transform: 'none' },
      { transform: 'translate(' + (to.x + dst.dx - now.left) + 'px,'
                 + (to.y + dst.dy - now.top) + 'px) rotate('
                 + dst.rot + 'deg) scale(' + dst.sc + ')' }
    ], { duration: FLIGHT, delay: CLEAR, easing: FLIGHT_EASE, fill: 'both' });
    anim.finished.then(done).catch(done);
  }

  /* Every way out goes through here, and none of them closes the panel itself:
     they walk the history back and let popstate do it. That is the only way the
     URL and what is on screen cannot drift apart -- the browser's own back
     button and the close button then run the identical path. Without a dossier
     entry behind us (pushState was refused) there is nothing to walk, so close
     on the spot. */
  function requestClose() {
    if (!open) return;
    if (atDossier) { atDossier = false; history.back(); }
    else closeCard();
  }

  window.addEventListener('popstate', e => {
    const href = e.state && e.state.dsr;
    const card = href ? cards.find(c => c.dataset.href === href) : null;
    atDossier = !!card;
    if (open && open !== card) closeCard();
    if (card && !open) openCard(card, false);
  });

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); return; }
    if (e.key !== 'Tab') return;
    const focusable = sheet.querySelectorAll(
      'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  }

  cards.forEach(card => {
    const link = card.querySelector('.proj-open');
    if (!link) return;
    link.addEventListener('click', e => {
      /* A modified click is a request for a second tab, or a saved page. Let
         the link be a link; only a plain left click becomes the overlay. */
      if (e.defaultPrevented || e.button !== 0
          || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openCard(card);
    });
    /* Warm the fetch on the approach rather than on the click. A pointer that
       reaches the card, or a tab that lands on it, is a few hundred
       milliseconds of notice -- more than the request needs. */
    const warm = () => { load(card.dataset.href).catch(() => {}); };
    card.addEventListener('pointerenter', warm);
    card.addEventListener('pointerdown', warm);
    link.addEventListener('focus', warm);
  });
  shut.addEventListener('click', requestClose);
  scrim.addEventListener('click', requestClose);
  /* The card in the rail is the door you came through, so it closes too. */
  wrap.addEventListener('click', requestClose);
})();

/* ── nav scroll state ── */
const nav  = document.getElementById('nav');
const navA = document.querySelectorAll('.nav-links a');

window.addEventListener('scroll', () => {
  let cur = '';
  document.querySelectorAll('section[id]').forEach(s => {
    if (window.scrollY >= s.offsetTop - 120) cur = s.id;
  });
  navA.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
}, { passive: true });

/* ── mobile menu ── */
const burger   = document.getElementById('burger');
const navlinks = document.getElementById('navlinks');
burger.addEventListener('click', () => {
  const open = navlinks.classList.toggle('open');
  burger.setAttribute('aria-expanded', String(open));
});
navA.forEach(a => a.addEventListener('click', () => {
  navlinks.classList.remove('open');
  burger.setAttribute('aria-expanded', 'false');
}));

/* ── smooth scroll ── */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', function(e) {
    const t = document.querySelector(this.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - nav.offsetHeight, behavior: 'smooth' });
  });
});

/* ── footer year ── */
document.getElementById('yr').textContent = new Date().getFullYear();
