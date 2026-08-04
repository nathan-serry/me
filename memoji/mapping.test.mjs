import assert from 'node:assert/strict';
import test from 'node:test';

import {
  frameForAngle,
  pointerVector,
  shortestDelta,
  stepToward,
  wrapIndex,
} from './mapping.js';

const COUNT = 120;
const VIEWPORT = { width: 1000, height: 600 };
const CENTRE = { x: 500, y: 300 };

test('wrapIndex folds values into range from both directions', () => {
  assert.equal(wrapIndex(0, COUNT), 0);
  assert.equal(wrapIndex(119, COUNT), 119);
  assert.equal(wrapIndex(120, COUNT), 0);
  assert.equal(wrapIndex(125, COUNT), 5);
  assert.equal(wrapIndex(-1, COUNT), 119);
  assert.equal(wrapIndex(-121, COUNT), 119);
});

test('pointerVector gives screen-space angles from the avatar centre', () => {
  const right = pointerVector({ x: 900, y: 300 }, CENTRE, VIEWPORT);
  assert.equal(right.angle, 0);

  // y grows downwards on screen, so straight down is +PI/2.
  const down = pointerVector({ x: 500, y: 590 }, CENTRE, VIEWPORT);
  assert.ok(Math.abs(down.angle - Math.PI / 2) < 1e-9);

  const up = pointerVector({ x: 500, y: 10 }, CENTRE, VIEWPORT);
  assert.ok(Math.abs(up.angle + Math.PI / 2) < 1e-9);

  const left = pointerVector({ x: 100, y: 300 }, CENTRE, VIEWPORT);
  assert.ok(Math.abs(Math.abs(left.angle) - Math.PI) < 1e-9);
});

test('pointerVector normalises axes so aspect ratio does not skew the angle', () => {
  // The same proportional position on a wide and a tall viewport must give the
  // same angle -- otherwise the head points somewhere else on every monitor.
  const wide = pointerVector({ x: 750, y: 450 }, CENTRE, { width: 1000, height: 600 });
  const tall = pointerVector({ x: 300, y: 600 }, { x: 200, y: 400 }, { width: 400, height: 800 });
  assert.ok(Math.abs(wide.angle - tall.angle) < 1e-9);
});

test('pointerVector radius grows towards the viewport edge', () => {
  const near = pointerVector({ x: 520, y: 300 }, CENTRE, VIEWPORT);
  const far = pointerVector({ x: 990, y: 300 }, CENTRE, VIEWPORT);
  assert.ok(near.radius < 0.1);
  assert.ok(far.radius > 0.9);
  assert.equal(pointerVector(CENTRE, CENTRE, VIEWPORT).radius, 0);
});

test('frameForAngle spreads a full turn across every frame', () => {
  const config = { frameCount: COUNT };
  assert.equal(frameForAngle(0, config), 0);
  assert.equal(frameForAngle(Math.PI / 2, config), COUNT / 4);
  assert.equal(frameForAngle(Math.PI, config), COUNT / 2);
  // A full turn wraps back to the start rather than running off the end.
  assert.ok(Math.abs(frameForAngle(2 * Math.PI, config)) < 1e-9);
});

test('frameForAngle stays in range for angles either side of zero', () => {
  for (let deg = -720; deg <= 720; deg += 7) {
    const index = frameForAngle((deg * Math.PI) / 180, { frameCount: COUNT });
    assert.ok(index >= 0 && index < COUNT, `${deg} -> ${index}`);
  }
});

test('offsetDegrees rotates which frame a given angle selects', () => {
  const base = frameForAngle(0, { frameCount: COUNT });
  const shifted = frameForAngle(0, { frameCount: COUNT, offsetDegrees: 90 });
  assert.equal(base, 0);
  assert.equal(shifted, COUNT / 4);

  // The recording's first frame sits at -106.48 degrees; offsetting by its
  // negation must map that pointer angle back to frame 0.
  const baseAngle = -106.48;
  const index = frameForAngle((baseAngle * Math.PI) / 180, {
    frameCount: COUNT,
    offsetDegrees: -baseAngle,
  });
  assert.ok(Math.abs(index) < 1e-9);
});

test('direction flips the sense of rotation', () => {
  const cw = frameForAngle(Math.PI / 2, { frameCount: COUNT, direction: 1 });
  const ccw = frameForAngle(Math.PI / 2, { frameCount: COUNT, direction: -1 });
  assert.equal(cw, COUNT / 4);
  assert.equal(ccw, COUNT - COUNT / 4);
});

test('shortestDelta takes the short way across the seam', () => {
  assert.equal(shortestDelta(118, 2, COUNT), 4);
  assert.equal(shortestDelta(2, 118, COUNT), -4);
  assert.equal(shortestDelta(10, 20, COUNT), 10);
  assert.equal(shortestDelta(20, 10, COUNT), -10);
  assert.equal(shortestDelta(0, 0, COUNT), 0);
});

test('shortestDelta never exceeds half a turn', () => {
  for (let current = 0; current < COUNT; current += 1) {
    for (let target = 0; target < COUNT; target += 1) {
      const delta = shortestDelta(current, target, COUNT);
      assert.ok(Math.abs(delta) <= COUNT / 2, `${current}->${target} = ${delta}`);
      assert.equal(wrapIndex(current + delta, COUNT), target);
    }
  }
});

test('stepToward converges on the target without overshooting', () => {
  let current = 0;
  const target = 30;
  let previousGap = Math.abs(shortestDelta(current, target, COUNT));
  for (let i = 0; i < 200; i += 1) {
    current = stepToward(current, target, COUNT, 0.1);
    const gap = Math.abs(shortestDelta(current, target, COUNT));
    assert.ok(gap <= previousGap + 1e-9, 'gap must never grow');
    previousGap = gap;
  }
  assert.ok(previousGap < 0.01, `expected convergence, gap ${previousGap}`);
});

test('stepToward crosses the seam the short way', () => {
  // Starting at 118 and aiming for 2, it must move forwards through 119/0,
  // never backwards through the whole sequence.
  let current = 118;
  const visited = [];
  for (let i = 0; i < 60; i += 1) {
    current = stepToward(current, 2, COUNT, 0.25);
    visited.push(current);
  }
  assert.ok(visited.some((v) => v < 5), 'should reach the low end');
  assert.ok(!visited.some((v) => v > 40 && v < 100), 'should not travel the long way');
  assert.ok(Math.abs(shortestDelta(current, 2, COUNT)) < 0.01);
});

test('stepToward with ease 1 lands exactly on the target', () => {
  assert.equal(stepToward(118, 2, COUNT, 1), 2);
  assert.equal(stepToward(2, 118, COUNT, 1), 118);
});

test('stepToward result is always a valid index', () => {
  for (let current = 0; current < COUNT; current += 3) {
    for (let target = 0; target < COUNT; target += 3) {
      const next = stepToward(current, target, COUNT, 0.1);
      assert.ok(next >= 0 && next < COUNT, `${current}->${target} = ${next}`);
    }
  }
});
