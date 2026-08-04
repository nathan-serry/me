/**
 * Pointer -> frame maths for the memoji.
 *
 * Kept free of the DOM so it can be tested with `node --test mapping.test.mjs`.
 *
 * The shipped frames are resampled to be evenly spaced along the head's motion
 * (see tools/build_frames.py), so frame index and angle are treated as the same
 * axis: one frame is 360/frameCount degrees of head rotation. That is what lets
 * the lookup be a single multiply and the smoothing run in frame space.
 */

const TAU = Math.PI * 2;

/** Wrap a possibly-negative, possibly-huge index into [0, count). */
export function wrapIndex(value, count) {
  return ((value % count) + count) % count;
}

/**
 * Direction and strength of the pointer relative to the avatar.
 *
 * Both axes are normalised by the viewport's half-size, so "cursor at the right
 * edge" means the same thing on a 4K monitor as on a laptop. Without that, wide
 * screens flatten every angle towards horizontal.
 *
 * @returns {{angle: number, radius: number}} angle in radians (0 = right,
 *   +PI/2 = down, matching screen coordinates), radius roughly 0..1.
 */
export function pointerVector(pointer, centre, viewport) {
  const dx = (pointer.x - centre.x) / (viewport.width / 2);
  const dy = (pointer.y - centre.y) / (viewport.height / 2);
  return { angle: Math.atan2(dy, dx), radius: Math.hypot(dx, dy) };
}

/**
 * The frame whose head points along `angle`.
 *
 * `offsetDegrees` calibrates which pointer angle corresponds to frame 0 -- the
 * recording does not start at any particular compass point, and the front
 * camera mirrors the image, so this is found by eye in the dev lab rather than
 * derived. `direction` (+1/-1) flips the sense of rotation.
 *
 * @returns {number} a fractional index in [0, frameCount)
 */
export function frameForAngle(angle, { frameCount, offsetDegrees = 0, direction = 1 }) {
  const degrees = (angle * 360) / TAU;
  return wrapIndex(((degrees * direction + offsetDegrees) / 360) * frameCount, frameCount);
}

/**
 * Signed distance from `current` to `target` taking the short way round.
 *
 * The sequence is a loop, so frame 118 is two steps from frame 2, not 116.
 * Without this the head unwinds all the way back through the whole rotation
 * every time the cursor crosses the seam.
 */
export function shortestDelta(current, target, count) {
  const half = count / 2;
  let delta = (target - current) % count;
  if (delta > half) delta -= count;
  if (delta < -half) delta += count;
  return delta;
}

/**
 * Ease `current` towards `target` by a fraction of the remaining distance.
 * Gives the head a sense of weight instead of snapping between poses.
 */
export function stepToward(current, target, count, ease) {
  return wrapIndex(current + shortestDelta(current, target, count) * ease, count);
}
