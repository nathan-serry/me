# Cursor-following memoji

An avatar whose head turns to follow the visitor's cursor. It is a sequence of
transparent WebP frames from one Memoji head rotation, swapped by an `<img>` as
the mouse moves. No video, no canvas, no 3D.

Based on the technique in <https://reuben.science/posts/making-my-memoji>, with
one significant departure — see [Resampling by angle](#resampling-by-angle).

Preview it (ES modules need a real server, `file://` will not work):

```bash
python3 -m http.server 8000     # from the repo root
open http://localhost:8000/memoji/
```

---

## Rebuilding from a new recording

This is the path to re-run when the recording gets redone. Two passes, because
choosing the loop range is a judgement call.

### 1. Record

In **Messages → a conversation → the Memoji button → record a video.** Not
Memoji *stickers* — they only offer a handful of poses.

The motion matters more than anything else in this pipeline:

- Keep your eyes on the camera the whole time.
- Keep your distance from the phone constant.
- Rotate your head **slowly, in a full circle** — as if tracing the rim of a
  hula hoop with your nose. Up → up-right → right → down-right → down →
  down-left → left → up-left → back to up.
- **Record four or more full rotations in one take, without stopping.** This is
  the single most effective thing you can do. The build ships one revolution,
  and `find_laps.py` scores every lap in the take, so more laps means a better
  one gets picked. Six laps produced a seam of 1.24 against an adjacent-frame
  distance of 1.27 — an invisible loop — without any lap being recorded
  carefully. Two laps would probably not have got there.
- **Exaggerate the up and down.** The natural instinct is to turn side to side
  far more than you tilt up and down. Both takes so far came out well over twice
  as wide as tall (±55 px of head travel horizontally against ±24 px vertically
  in the second), which makes the head respond weakly to vertical cursor
  movement. Push your chin further up and further down than feels right. Check
  the `amplitude` line in pass 1: aim for cy at least half of cx.
- **Close the circle rather than stopping wherever you land.** Come back round
  to the pose you were in when the last lap started — do *not* return to a
  neutral head-on pose, which is a different pose. With enough laps this matters
  much less, since a mid-take lap can be used instead of the last one.
- Hold still for a second at the end, *then* stop recording. Apple plays a reset
  animation when the recording stops; the pause gives you something to cut.
- Drop the `.mov` in `bronnen/`.

What the pipeline does **not** need you to get right: constant rotation speed, a
tidy start, or trimming the reset — those are measured and handled. Only the
shape of the circle and the closing pose matter.

### 2. Inspect

```bash
rm -rf bronnen/.work                       # discard the previous recording
memoji/tools/build.sh bronnen/YourVideo.mov
```

This compiles the extractor, dumps every frame as a transparent PNG to
`bronnen/.work/raw/`, prints the head's measured path, and then ranks every
complete revolution in the take:

```
   range          frames   seam
    870-1062       192    1.242  clean
   1045-1246       201    1.325  ok
```

`find_laps.py` measures the head's unwrapped angle across the whole recording,
finds every pair of frames a full 360° apart, and scores each pair by how
different the two frames actually *look*. That is what a clean loop is: a lap
that ends on the pose it started from.

The number to judge a seam against — printed just above the table — is how much
two *consecutive* frames differ. A seam at or below that is invisible, because
crossing it costs no more than any other step in the loop.

Take the top row unless that lap has some flaw the pixels cannot see: eyes off
camera, a blink, a hand in shot. Then take the next `clean` or `ok` row. Apple's
reset animation never wins, because it does not close a circle.

Sanity checks, if you want them: the printed `amplitude` line tells you how
lopsided the circle was (a cy figure much under half the cx figure means the
head will barely respond to vertical cursor movement), and `build_frames.py`
refuses outright to build a range that sweeps under 300°.

### 3. Build

```bash
memoji/tools/build.sh bronnen/YourVideo.mov --range LO HI
```

Re-extraction is skipped if `bronnen/.work/raw/` is populated, and the
measurement pass is cached, so tuning `--count` / `--quality` is quick.

```bash
memoji/tools/build.sh bronnen/YourVideo.mov --range LO HI --count 144 --quality 82
```

Then set `offsetDegrees` in `memoji.js` to `-manifest.angles[0]`, which assumes
the head's silhouette drifts towards whatever it is looking at. That is close
but not exact, so reload the dev lab, nudge the **calibration offset** slider
until the head really looks where the cursor is, tick **reverse rotation** if it
turns the wrong way, and press **copy constants**.

---

## What this build used

| | |
|---|---|
| source | `bronnen/NieuweMemoji.mov`, 640×480, ~25 s, 60 fps, HEVC with alpha |
| extracted | 1499 PNG frames |
| contents | **six** complete revolutions, 2160° of sweep in total |
| loop range | frames **870–1062** (192 frames, sweep 361.2°) |
| why that lap | best of the six: the first and last frame differ by 1.24 mean absolute pixels, against 1.27 for two *consecutive* frames — the seam is no larger than an ordinary frame step |
| pace | strays 16% from constant — the resampling corrects this |
| neutral frame | source frame **1440** (24.0 s), shipped as `centre.webp` — see below |
| shipped | 160 slots / 141 distinct files, 2.25° per slot |
| crop | 348×352 at (141, 46) |
| quality | `cwebp -q 75 -m 6 -sharp_yuv -alpha_q 100` |
| total | **1.42 MB** (10.8 KB of it is `centre.webp`, the only thing a phone fetches) |

Tuned constants live in `DEFAULTS` at the top of `memoji.js`.

### The neutral frame is picked by hand

`build_frames.py` chooses it automatically: the frame whose centroid sits
closest to the centre of the path, i.e. the head pointing straight ahead. That
is geometrically right and photographically wrong — the head can be square to
the camera while the *eyes* are still following the previous turn, which is
exactly what frame 1211 did.

Frame 1440, from the still moment after the last lap, has both: head level and
eyes on the lens. It is not inside the loop range, so nothing else changes —
its alpha box (246×290 at 190,55) sits well inside the shared crop, and its
head is 246 px wide against the loop's 248 px average, so there is no size pop
when the sequence takes over from it.

Re-running the build will revert this. To restore it by hand:

```sh
cwebp -quiet -q 75 -m 6 -sharp_yuv -mt -alpha_q 100 -crop 141 46 348 352 \
  bronnen/.work/raw/frame-01440.png -o memoji/frames/centre.webp
```

then set `centreSource` in `manifest.json` to the frame number. Everything else
in the manifest is unaffected.

---

## Resampling

The reference article keeps every 3rd frame and assumes frame index maps
linearly to head angle. That assumption does not survive a hand-made recording.
In the lap shipped here, the first half by frame number carries **64%** of the
head's movement and the second half 36% — plain decimation would make the head
rush, then crawl, drifting roughly 58° out of step with the cursor.

So `build_frames.py` keeps N frames evenly spaced along the head's *movement*
rather than along the timeline. The shipped frames are then uniform, and the
runtime lookup stays a single multiply.

**What "movement" is measured as:** how much each frame differs from the one
before it — mean absolute pixel difference, composited on grey so alpha counts
— accumulated along the lap.

### Why not the head's angle

The obvious measure is where the head points: the angle of the silhouette's
centroid about the centre of the path it traces. That was the first
implementation and it **failed**, so do not reach for it again.

As the head turns to profile, the silhouette *reshapes* rather than translating
— the hair mass swings across, the chin comes forward. The centroid angle
therefore runs backwards for about sixty frames while the head is plainly still
rotating forwards. Frames on either side of that backtrack then tie for the same
target angle, neighbouring slots alternate between them, and the head visibly
judders left and right every other frame near the top of the loop.

None of the obvious repairs work:

| attempt | result |
|---|---|
| smoothing the centroid | worst backtrack 9.6° → 4.2°, still 26 reversals |
| circularising the ellipse first | halves the backtrack, does not remove it |
| moving average over the angle itself | still not monotonic at any window up to 41 |
| polynomial fit, degree 3–9 | **not monotonic at any degree** — so this is not noise |
| clamping to a running maximum | monotonic, but skips 61 frames at once: a 10.2 pixel jump against a 1.7 mean |
| isotonic regression | pools the violation into a flat plateau, so same jump |

Accumulated visual change cannot fail this way: it only ever increases, so the
chosen frames always advance through the recording. Monotonicity is structural,
not something that has to be checked for and patched — though `resample()`
asserts it anyway.

What it assumes in exchange: that the head's appearance changes at a roughly
steady rate per degree turned. That is close but not exact — a profile view
changes faster than a front-on one — which is why the calibration offset is
still set by eye rather than computed.

### Measured result

| | |
|---|---|
| steps that run backwards | **0** (was 16 of 160) |
| largest jump between neighbouring slots | **2 source frames** (was 61) |
| pixel difference per step | mean 1.46, max **2.94** (was 10.24) |
| the seam | 1.30 — **90% of an average step**, so crossing it is invisible |

19 of the 160 slots resolve to the same file as their neighbour where the head
lingered; that is the signal to stop raising `--count`.

A *worse* recording still works, as long as it contains one complete rotation.
Uneven speed is corrected; only a missing or partial circle is fatal.

---

## Files

```
memoji/
  index.html          dev lab: preview + live readout + tuning sliders
  memoji.css
  memoji.js           loader, pointer tracking, render loop
  mapping.js          pure angle -> frame maths (no DOM)
  mapping.test.mjs    node --test
  memoji.test.mjs     node --test, stubbed browser
  frames/
    frame-000..120.webp
    centre.webp       neutral portrait: placeholder, fallback, and mobile
    manifest.json     frame list, angles, crop, build metadata
  tools/
    build.sh          the pipeline; start here
    extract.swift     AVFoundation frame extractor
    analyse.py        head-path measurement and loop matching
    find_laps.py      ranks the take's revolutions by seam quality
    build_frames.py   resampling, crop, WebP encoding
bronnen/.work/        scratch: ~300 MB of PNGs. Gitignored, safe to delete.
```

Run the tests with:

```bash
node --test memoji/mapping.test.mjs memoji/memoji.test.mjs
```

---

## Behaviour

**Loading.** The neutral frame loads first and is shown immediately, so nobody
watches an empty box. The rest download in parallel while pointer movement is
already being recorded — otherwise the head would snap to a new pose the instant
loading finished. Interaction turns on only once every frame is decoded.

**Fallback.** If the sequence has not arrived within 5 seconds, the outstanding
requests are cancelled and the neutral frame stays. A visitor on a bad
connection gets an ordinary profile picture, not a broken animation.

**Mobile and reduced motion.** Below 860px, on coarse pointers, or under
`prefers-reduced-motion`, only `centre.webp` is ever requested — about 11 KB
instead of 1.5 MB. On the live site the hero below 860px does not run
`memoji.js` at all: the `<img>` carries `src="memoji/frames/centre.webp"` in
the markup, so the face is there with no script and no second request.

**Idle.** The render loop stops once the head catches up with the cursor and
restarts on the next pointer event, so a still cursor costs nothing.

**Pointer leaves the window.** The head holds its last pose. There is no true
neutral frame inside the loop to ease back to, and cutting to `centre.webp`
would pop.

---

## Do not

These were dead ends in the original article; there is no need to rediscover
them.

- **Do not use video playback or `.currentTime` scrubbing.** Safari copes,
  Chrome jitters badly, because seeking to an arbitrary frame means decoding
  every frame back to the previous keyframe. Independent images have no such
  dependency.
- **Do not use FFmpeg to extract frames.** It cannot preserve the alpha channel
  of Apple's HEVC-with-alpha and silently gives you a black background.
  `tools/extract.swift` uses AVFoundation instead.
- **Do not crop frames individually.** The crop rectangle must be the union
  across the whole sequence, or the head jitters inside its own box.
- **Do not use canvas, WebGL, Three.js, or try to reconstruct the avatar in 3D.**
- **Do not replace frame swapping with CSS transforms.**
- **Do not make the smoothing wrap-unaware.** Frame 118 is two steps from frame
  2, not 116; without `shortestDelta` the head unwinds through the entire
  rotation every time the cursor crosses the seam.

---

## When it looks wrong

| Symptom | Cause | Fix |
|---|---|---|
| Black background instead of transparent | Alpha lost in extraction | Not fixable downstream. Check `extract.swift` still requests `kCVPixelFormatType_32BGRA`; do not reach for FFmpeg |
| Dark fringe around the head | Premultiplied alpha | Unpremultiply in ImageMagick before `cwebp` |
| Head jitters or shifts between frames | Per-frame crop instead of a shared rectangle | `union_box` in `build_frames.py` must cover every kept frame |
| Head jerks at one cursor position | Wrap-unaware smoothing at the loop seam | `stepToward` must use `shortestDelta` |
| Head lags then rushes as the cursor circles | Frames uneven along the motion | This is what the resampling fixes; check the build used `build_frames.py`, not a fixed stride |
| Head judders back and forth every other frame | Resampling parameter is not monotonic | See [Why not the head's angle](#why-not-the-heads-angle). `resample()` asserts against it; if the assert fires, the parameter is wrong, not the recording |
| Head turns the wrong way | Mirroring from the front camera | Tick **reverse rotation** in the dev lab |
| Head points 90° off the cursor | Calibration | Slide **calibration offset** |
| `build_frames.py` refuses to build | The range sweeps under 300° | The range is wrong, or the take has no complete rotation. Re-record |
| Motion looks steppy | Too few frames | Raise `--count` before raising `--quality`; frame count sells the illusion |
| Payload too big | Quality | Lower `--quality` first — q78 and q88 are indistinguishable at this display size — then `--count` |
