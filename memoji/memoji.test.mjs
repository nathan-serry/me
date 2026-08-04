/**
 * Loader and render-loop tests for memoji.js.
 *
 * These cover the behaviour that is easy to get wrong and invisible when it
 * breaks: that phones never download the sequence, that a slow connection
 * degrades to a static portrait instead of hanging, and that the frame on
 * screen actually tracks the pointer. The browser bits (Image, fetch, rAF,
 * matchMedia) are stubbed, so this runs under plain `node --test`.
 */

import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('./frames/manifest.json', import.meta.url)));

/** Install a fake browser. Returns handles for driving it. */
function stubBrowser({ staticMode = false, stall = false } = {}) {
  const requested = [];
  const listeners = new Map();
  const pending = [];
  let now = 0;

  class FakeImage {
    constructor() {
      this._src = '';
      this.complete = false;
      this.decoding = '';
    }
    set src(value) {
      this._src = value;
      if (!value) return; // dropping src cancels the request
      requested.push(value);
      const settle = () => { this.complete = true; this.onload?.(); };
      // The centre frame always resolves; the sequence can be made to stall.
      if (stall && !value.includes(manifest.centreFrame)) pending.push(settle);
      else queueMicrotask(settle);
    }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
  }

  // Only requestAnimationFrame is faked. setTimeout is left alone -- replacing
  // it deadlocks the test runner, so the load budget is shortened instead.
  const frames = [];
  globalThis.Image = FakeImage;
  globalThis.performance = { now: () => (now += 1) };
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = () => {};
  globalThis.fetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => {
      assert.ok(url.endsWith('manifest.json'), url);
      return manifest;
    },
  });
  globalThis.window = {
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: () => ({ matches: staticMode }),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener: (type, fn) => {
      listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
    },
  };
  globalThis.document = {
    hidden: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  globalThis.AbortController = class {
    constructor() {
      this._handlers = [];
      this.signal = { addEventListener: (_, fn) => this._handlers.push(fn) };
    }
    abort() { this._handlers.forEach((fn) => fn()); }
  };

  return {
    requested,
    /** Fire a pointermove and run the animation loop to convergence. */
    move(x, y) {
      (listeners.get('pointermove') ?? []).forEach((fn) => fn({ clientX: x, clientY: y }));
      for (let i = 0; i < 500 && frames.length; i += 1) frames.shift()();
    },
    releaseStalled() { pending.splice(0).forEach((fn) => fn()); },
  };
}

function fakeElement() {
  return {
    src: '',
    width: 0,
    height: 0,
    getBoundingClientRect: () => ({ left: 500, top: 300, width: 200, height: 200 }),
  };
}

afterEach(() => {
  for (const key of ['Image', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
    'fetch', 'window', 'document', 'AbortController']) {
    delete globalThis[key];
  }
});

test('phones and reduced-motion get the neutral frame and nothing else', async () => {
  const browser = stubBrowser({ staticMode: true });
  const { createMemoji } = await import(`./memoji.js?static=${Date.now()}`);
  const element = fakeElement();

  const memoji = await createMemoji(element, { basePath: './frames/' });

  assert.equal(memoji.state.mode, 'static');
  assert.equal(browser.requested.length, 1, 'exactly one image request');
  assert.ok(browser.requested[0].endsWith(manifest.centreFrame));
  assert.ok(element.src.endsWith(manifest.centreFrame));
});

test('desktop preloads every distinct frame and goes live', async () => {
  const browser = stubBrowser();
  const { createMemoji } = await import(`./memoji.js?live=${Date.now()}`);
  const element = fakeElement();

  const memoji = await createMemoji(element, { basePath: './frames/' });

  assert.equal(memoji.state.mode, 'live');
  const distinct = new Set(manifest.frames).size;
  assert.equal(memoji.state.loaded, distinct);
  // centre frame plus one request per distinct frame, no duplicates.
  assert.equal(browser.requested.length, distinct + 1);
  assert.equal(new Set(browser.requested).size, distinct + 1);
});

test('the displayed frame follows the pointer around the loop', async () => {
  const browser = stubBrowser();
  const { createMemoji } = await import(`./memoji.js?track=${Date.now()}`);
  const element = fakeElement();
  const memoji = await createMemoji(element, { basePath: './frames/', ease: 1, deadzone: 0 });

  // Avatar centre sits at (600, 400); sample four cardinal directions.
  const seen = new Map();
  for (const [name, x, y] of [['right', 1150, 400], ['down', 600, 780],
    ['left', 50, 400], ['up', 600, 20]]) {
    browser.move(x, y);
    seen.set(name, memoji.state.displayed);
  }

  assert.equal(new Set(seen.values()).size, 4, `distinct frames per direction: ${[...seen]}`);
  for (const index of seen.values()) {
    assert.ok(index >= 0 && index < manifest.frameCount);
  }
  assert.ok(element.src.includes('.webp'));
});

test('opposite pointer directions select opposite ends of the loop', async () => {
  const browser = stubBrowser();
  const { createMemoji } = await import(`./memoji.js?opposite=${Date.now()}`);
  const memoji = await createMemoji(fakeElement(), {
    basePath: './frames/', ease: 1, deadzone: 0,
  });

  browser.move(1150, 400);
  const right = memoji.state.displayed;
  browser.move(50, 400);
  const left = memoji.state.displayed;

  const half = manifest.frameCount / 2;
  const apart = Math.abs(((right - left + manifest.frameCount) % manifest.frameCount) - half);
  assert.ok(apart <= 2, `expected ~${half} frames apart, got ${right} vs ${left}`);
});

test('the dead zone stops the head chasing a cursor sitting on it', async () => {
  const browser = stubBrowser();
  const { createMemoji } = await import(`./memoji.js?dead=${Date.now()}`);
  const memoji = await createMemoji(fakeElement(), {
    basePath: './frames/', ease: 1, deadzone: 0.5,
  });

  browser.move(1150, 400);
  const before = memoji.state.displayed;
  browser.move(605, 405); // a pixel off the avatar centre
  assert.equal(memoji.state.displayed, before, 'target should hold inside the dead zone');
});

test('destroy() works after the loader returned early', async () => {
  // Static mode and the load timeout both return before the visibility and
  // resize handlers are reached. When those were consts, destroy() hit their
  // dead zone and threw.
  stubBrowser({ staticMode: true });
  const { createMemoji } = await import(`./memoji.js?destroy=${Date.now()}`);
  const memoji = await createMemoji(fakeElement(), { basePath: './frames/' });

  assert.equal(memoji.state.mode, 'static');
  assert.doesNotThrow(() => memoji.destroy());
});

test('a stalled download falls back to the static portrait', async () => {
  stubBrowser({ stall: true });
  const { createMemoji } = await import(`./memoji.js?slow=${Date.now()}`);
  const element = fakeElement();

  const memoji = await createMemoji(element, { basePath: './frames/', loadTimeoutMs: 30 });

  assert.equal(memoji.state.mode, 'static');
  assert.ok(element.src.endsWith(manifest.centreFrame), 'keeps the neutral portrait');
  assert.ok(memoji.state.loaded < memoji.state.total, 'did not finish loading');
});
