/**
 * Cursor-following memoji: swaps between pre-rendered frames of one head
 * rotation so the avatar appears to look at the pointer.
 *
 * It is deliberately not video. Scrubbing a compressed video with currentTime
 * jitters badly in Chrome, because reaching an arbitrary frame means decoding
 * every frame back to the last keyframe. Individual images have no such
 * dependency: showing frame 90 costs the same as showing frame 2.
 */

import { frameForAngle, pointerVector, shortestDelta, stepToward, wrapIndex } from './mapping.js';

export const DEFAULTS = {
  // Which pointer angle frame 0 corresponds to. The recording starts at an
  // arbitrary point in the rotation and the front camera mirrors the image, so
  // this is calibrated by eye in the dev lab. The starting point is the
  // geometric one: -manifest.angles[0], i.e. assume the head's silhouette
  // drifts towards whatever it is looking at.
  offsetDegrees: 18.5,
  direction: 1,
  // Fraction of the remaining distance covered per frame. Lower feels heavier.
  ease: 0.15,
  // Below this normalised distance the pointer is basically on top of the
  // avatar, where tiny movements swing the angle wildly. Hold instead.
  deadzone: 0.05,
  // How long to wait for the sequence before giving up and staying static.
  loadTimeoutMs: 5000,
  // Widths where the hero portrait is hidden anyway -- never spend the bytes.
  staticQuery: '(max-width: 860px), (pointer: coarse), (prefers-reduced-motion: reduce)',
};

const SETTLED = 0.01; // frames; below this the loop can idle until input

function loadImage(url, signal) {
  const image = new Image();
  image.decoding = 'async';
  const done = new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`failed to load ${url}`));
  });
  if (signal) {
    signal.addEventListener('abort', () => {
      // Dropping the src is what actually cancels an in-flight image request.
      if (!image.complete) image.src = '';
    }, { once: true });
  }
  image.src = url;
  return { image, done };
}

/**
 * @param {HTMLImageElement} element  the <img> to drive
 * @param {object} options            overrides for DEFAULTS, plus `basePath`
 * @returns {Promise<object>} a controller for tuning and inspection
 */
export async function createMemoji(element, options = {}) {
  const config = { ...DEFAULTS, ...options };
  const basePath = (options.basePath ?? './frames/').replace(/\/?$/, '/');

  const manifest = await fetch(`${basePath}manifest.json`).then((response) => {
    if (!response.ok) throw new Error(`manifest: ${response.status}`);
    return response.json();
  });

  const frameCount = manifest.frameCount;
  const startedAt = performance.now();

  const state = {
    mode: 'loading',        // loading | static | live
    current: 0,             // fractional frame index
    target: 0,
    angle: 0,
    radius: 0,
    loaded: 0,
    total: new Set(manifest.frames).size,
    elapsedMs: 0,
    displayed: -1,
  };

  // Declared before the pointer listener: events can arrive while the frames
  // are still downloading, and wake() must not touch an uninitialised binding.
  let raf = null;
  function wake() {
    if (state.mode === 'live' && raf === null && !document.hidden) {
      raf = requestAnimationFrame(tick);
    }
  }

  // Pointer is tracked from the very first moment, before any frame has
  // arrived. Otherwise the head snaps to a new pose the instant loading
  // finishes, which reads as a glitch rather than as tracking.
  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, seen: false };
  const onPointerMove = (event) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.seen = true;
    wake();
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // The neutral portrait: shown immediately, kept as the fallback, and the only
  // thing phones ever download.
  const centre = loadImage(`${basePath}${manifest.centreFrame}`);
  await centre.done;
  element.src = centre.image.src;
  element.width = manifest.crop.w;
  element.height = manifest.crop.h;

  const isStatic = window.matchMedia(config.staticQuery).matches;
  if (isStatic) {
    state.mode = 'static';
    state.elapsedMs = performance.now() - startedAt;
    window.removeEventListener('pointermove', onPointerMove);
    return controller();
  }

  const cache = new Map();
  const aborter = new AbortController();
  const pending = [...new Set(manifest.frames)].map((name) => {
    const { image, done } = loadImage(`${basePath}${name}`, aborter.signal);
    cache.set(name, image);
    return done.then(async () => {
      // Decode up front so the first swap to each frame cannot stall the
      // compositor mid-interaction.
      if (image.decode) await image.decode().catch(() => {});
      state.loaded += 1;
    });
  });

  const timeout = new Promise((resolve) => setTimeout(resolve, config.loadTimeoutMs));
  const complete = Promise.all(pending).then(() => 'ready');
  const outcome = await Promise.race([complete, timeout.then(() => 'timeout')]);
  state.elapsedMs = performance.now() - startedAt;

  if (outcome !== 'ready') {
    // A visitor on a slow connection gets an ordinary profile picture rather
    // than a half-animated one. Cancel whatever is still in flight.
    aborter.abort();
    state.mode = 'static';
    window.removeEventListener('pointermove', onPointerMove);
    return controller();
  }

  state.mode = 'live';

  // Point the head at wherever the pointer already is, without animating
  // through the whole rotation to get there.
  updateTarget();
  state.current = state.target;
  draw();

  function updateTarget() {
    const box = element.getBoundingClientRect();
    const vector = pointerVector(
      pointer,
      { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    state.radius = vector.radius;
    // Near the avatar the angle is dominated by noise, so hold the last target.
    if (vector.radius < config.deadzone) return;
    state.angle = vector.angle;
    state.target = frameForAngle(vector.angle, {
      frameCount,
      offsetDegrees: config.offsetDegrees,
      direction: config.direction,
    });
  }

  function draw() {
    const index = wrapIndex(Math.round(state.current), frameCount);
    if (index === state.displayed) return;
    state.displayed = index;
    // Swapping src to an already-decoded image is effectively free; this is the
    // whole reason the frame approach beats video scrubbing.
    element.src = cache.get(manifest.frames[index]).src;
  }

  function tick() {
    raf = null;
    updateTarget();
    state.current = stepToward(state.current, state.target, frameCount, config.ease);
    draw();
    // Idle once the head has caught up, so a still cursor costs nothing.
    if (Math.abs(shortestDelta(state.current, state.target, frameCount)) > SETTLED) wake();
  }

  // Declarations, not consts: static mode and the load timeout both return
  // before this point, and destroy() removes these unconditionally. A const
  // would still be in its dead zone there and throw a ReferenceError instead.
  // Removing a listener that was never added is a no-op, so this is safe.
  function onVisibility() { if (!document.hidden) wake(); }
  function onResize() { wake(); }
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('scroll', onResize, { passive: true });

  function controller() {
    return {
      manifest,
      state,
      get config() { return { ...config }; },
      set(values) {
        Object.assign(config, values);
        wake?.();
      },
      /** Frame currently on screen, for the dev lab readout. */
      get displayed() { return state.displayed; },
      destroy() {
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('scroll', onResize);
        if (raf !== null) cancelAnimationFrame(raf);
      },
    };
  }

  wake();
  return controller();
}
