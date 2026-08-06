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

  /* Delegated rather than a listener per element. .proj-card holds a nested
     <a>: with mouseenter/mouseleave per element, stepping off that inner link
     while still on the card fired mouseleave and shrank the ring even though
     the pointer had not left anything clickable. closest() asks "am I inside
     anything clickable", which stays true across nested elements. */
  const HOT = 'a,button,.pers-card,.proj-card,.tl-card,.flow-step';

  document.addEventListener('mouseover', e => {
    const hot = e.target instanceof Element && e.target.closest(HOT);
    document.body.classList.toggle('hovering', !!hot);
  });
  /* Pointer off the document entirely -- no mouseover follows to reset it. */
  document.addEventListener('mouseleave', () => document.body.classList.remove('hovering'));
}

/* ── theme ── */
const root     = document.documentElement;
const themeBtn = document.getElementById('theme-btn');
const icoSun   = document.getElementById('ico-sun');
const icoMoon  = document.getElementById('ico-moon');

themeBtn.addEventListener('click', () => {
  const dark = root.getAttribute('data-theme') === 'dark';
  root.setAttribute('data-theme', dark ? 'light' : 'dark');
  icoSun.style.display  = dark ? 'block' : 'none';
  icoMoon.style.display = dark ? 'none'  : 'block';
});

/* ── rotating word ── */
const words = ['Engineering Student', 'Software Developer', 'Problem Solver', 'Technology Enthusiast'];
let wi = 0;
const rotw = document.getElementById('rotw');

setInterval(() => {
  rotw.style.opacity   = '0';
  rotw.style.transform = 'translateY(-8px)';
  setTimeout(() => {
    wi = (wi + 1) % words.length;
    rotw.textContent     = words[wi];
    rotw.style.transform = 'translateY(8px)';
    setTimeout(() => {
      rotw.style.opacity   = '1';
      rotw.style.transform = 'translateY(0)';
    }, 30);
  }, 230);
}, 2700);

/* ── nav scroll state ── */
const nav  = document.getElementById('nav');
const navA = document.querySelectorAll('.nav-links a');

window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 20);
  let cur = '';
  document.querySelectorAll('section[id]').forEach(s => {
    if (window.scrollY >= s.offsetTop - 120) cur = s.id;
  });
  navA.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur));
}, { passive: true });

/* ── mobile menu ── */
const burger   = document.getElementById('burger');
const navlinks = document.getElementById('navlinks');
burger.addEventListener('click', () => navlinks.classList.toggle('open'));
navA.forEach(a => a.addEventListener('click', () => navlinks.classList.remove('open')));

/* ── scroll reveal ── */
const revObs = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('vis'); });
}, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

document.querySelectorAll('.reveal').forEach(el => revObs.observe(el));

/* ── skill bars ── */
const skillObs = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.querySelectorAll('.sb-fill').forEach(f => {
      setTimeout(() => { f.style.width = f.dataset.w + '%'; }, 120);
    });
    skillObs.unobserve(e.target);
  });
}, { threshold: 0.25 });

const skillSec = document.getElementById('skills');
if (skillSec) skillObs.observe(skillSec);

/* ── photo landing ── */
const photoPh = document.querySelector('.photo-ph');
if (photoPh) {
  const photoObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      setTimeout(() => e.target.classList.add('photo-landed'), 250);
      photoObs.unobserve(e.target);
    });
  }, { threshold: 0.2 });
  photoObs.observe(photoPh);
}

/* ── smooth scroll ── */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', function(e) {
    const t = document.querySelector(this.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - nav.offsetHeight, behavior: 'smooth' });
  });
});

/* ── projects: fanning deck ──
   Cards wait offstage on a ring below the stage. As the section is pinned,
   scroll deals them into an arc one by one; the already-placed cards shift
   aside to keep the fan centred. Falls back to the plain grid on narrow or
   short viewports, and when reduced motion is requested. */
(function deck() {
  const track = document.getElementById('deck-track');
  const stage = document.getElementById('deck-stage');
  if (!track || !stage) return;

  const cards = [...stage.querySelectorAll('.proj-card')];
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
  const HEAD     = 0.6;   // how far card 1 is already dealt when the pin starts
  const TAIL     = 0.12;  // scroll held with the full fan on screen
  const PER_CARD = 0.58;  // viewport heights of scroll per card

  let on = false, step = MAX_STEP, cardH = 470, stickyTop = 78, raf = 0;
  const hov = cards.map(() => 0);   // eased hover amount per card

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease  = t => 1 - Math.pow(1 - t, 3);

  cards.forEach((c, i) => {
    c.style.zIndex = i + 1;
    c.addEventListener('mouseenter', () => { c._h = 1; });
    c.addEventListener('mouseleave', () => { c._h = 0; });
  });

  function measure() {
    const stageH = Math.min(window.innerHeight - 88, 780);

    // the deck runs full-bleed so the fan has room to open
    const bleed = Math.max(0, (document.documentElement.clientWidth - track.clientWidth) / 2);
    stage.style.setProperty('--bleed', bleed + 'px');
    const avail = (track.clientWidth + 2 * bleed) / 2 - 24;

    // widest fan that still fits: the outer cards are rotated, so their
    // footprint is wider and taller than the card itself
    const rad = a => a * Math.PI / 180;
    step = MAX_STEP;
    let drop = 0;
    for (; step > 1; step -= 0.25) {
      const A = (n - 1) / 2 * step;
      drop = RADIUS * (1 - Math.cos(rad(A)));
      const h = clamp(stageH - drop - 60, 350, 425);
      const reach = RADIUS * Math.sin(rad(A))
                  + (CARD_W * Math.cos(rad(A)) + h * Math.sin(rad(A))) / 2;
      if (reach <= avail) break;
    }
    cardH = clamp(stageH - drop - 60, 350, 425);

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

    // continuous "cards dealt so far"; starts mid-pop so the stage is never empty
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
      c.style.setProperty('--op', clamp(t * 2.5, 0, 1).toFixed(3));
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
    measure();
    frame();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize);
  }

  function disable() {
    if (!on) return;
    on = false;
    track.classList.remove('deck-on');
    track.style.height = '';
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', onResize);
    cards.forEach(c => {
      ['--a', '--ty', '--sc', '--op', '--lift'].forEach(v => c.style.removeProperty(v));
      c.classList.remove('is-cur');
    });
  }

  function onResize() { measure(); schedule(); }
  function sync() { (wide.matches && !calmMQ.matches) ? enable() : disable(); }

  wide.addEventListener('change', sync);
  calmMQ.addEventListener('change', sync);
  sync();
})();

/* ── footer year ── */
document.getElementById('yr').textContent = new Date().getFullYear();
