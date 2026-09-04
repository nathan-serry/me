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
const setHeroHeight = () =>
  document.documentElement.style.setProperty('--hero-h', window.innerHeight + 'px');

setHeroHeight();
let lastWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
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

  /* Delegated rather than a listener per element. .proj holds a nested <a>:
     with mouseenter/mouseleave per element, stepping off that inner link while
     still on the card fired mouseleave and shrank the ring even though the
     pointer had not left anything clickable. closest() asks "am I inside
     anything clickable", which stays true across nested elements. */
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

themeBtn.addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') === 'dark';
  root.setAttribute('data-theme', dark ? 'light' : 'dark');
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
    if (r.bottom < 0 || r.top > window.innerHeight) return;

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
    : cards.length + ' selected projects';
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

  let on = false, step = MAX_STEP, cardH = 420, stickyTop = 78, raf = 0;
  const hov = cards.map(() => 0);   // eased hover amount per card

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease  = t => 1 - Math.pow(1 - t, 3);

  cards.forEach((c, i) => {
    c.style.zIndex = i + 1;
    /* schedule(), or the lift only animates while you happen to be scrolling:
       the rAF loop stops itself once nothing is moving, and pointer state alone
       was not waking it. */
    c.addEventListener('mouseenter', () => { c._h = 1; schedule(); });
    c.addEventListener('mouseleave', () => { c._h = 0; schedule(); });
  });

  function measure() {
    const stageH = Math.min(window.innerHeight - 88, 780);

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
    stage.style.setProperty('--pivot', (cardH / 2 + RADIUS) + 'px');
    track.style.height = (stageH + n * PER_CARD * window.innerHeight) + 'px';
    stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
  }

  function frame() {
    raf = 0;
    const r      = track.getBoundingClientRect();
    const travel = track.offsetHeight - stage.offsetHeight;
    const raw    = travel > 0 ? clamp((stickyTop - r.top) / travel, 0, 1) : 0;
    const p      = clamp((raw - LEAD) / (1 - LEAD - TAIL), 0, 1);

    // continuous "cards dealt so far"; starts at 1 so card one sits square
    const active  = HEAD + p * (n - HEAD);
    const centre  = (clamp(active, 1, n) - 1) / 2;
    const cur     = clamp(Math.round(active) - 1, 0, n - 1);
    let   moving  = false;

    cards.forEach((c, i) => {
      const t = clamp(active - i, 0, 1);
      const e = ease(t);

      hov[i] += ((c._h ? 1 : 0) - hov[i]) * 0.16;
      if (hov[i] > 0.002 || c._h) moving = true;

      c.style.setProperty('--a',  ((i - centre) * step + (1 - e) * 14) + 'deg');
      c.style.setProperty('--ty', ((1 - e) * (cardH * 1.25)) + 'px');
      c.style.setProperty('--sc', (0.94 + 0.06 * e).toFixed(4));
      const op = clamp(t * 2.5, 0, 1);
      c.style.setProperty('--op', op.toFixed(3));
      /* An undealt card is transparent but still there: it keeps taking pointer
         events and keyboard focus, including the link inside one of them.
         visibility takes it out of both until it is actually on the stage. */
      c.style.visibility = op < 0.05 ? 'hidden' : '';
      c.style.setProperty('--lift', (hov[i] * 20).toFixed(2) + 'px');
      c.style.zIndex = c._h ? 100 : i + 1;
      c.classList.toggle('is-cur', i === cur);
    });

    if (fill)    fill.style.width = (p * 100).toFixed(2) + '%';
    if (counter) counter.textContent = String(cur + 1).padStart(2, '0');

    if (moving) schedule();   // keep easing hover after scrolling stops
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }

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
    track.classList.remove('deck-on');
    stage.classList.remove('deck-on');
    track.style.height = '';
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', onResize);
    cards.forEach((c, i) => {
      ['--a', '--ty', '--sc', '--op', '--lift'].forEach(v => c.style.removeProperty(v));
      c.style.visibility = '';
      c._h = 0; hov[i] = 0;   // or a half-faded hover rides across the breakpoint
      c.classList.remove('is-cur');
    });
  }

  function onResize() { measure(); schedule(); }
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
