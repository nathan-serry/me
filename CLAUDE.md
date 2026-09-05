# nathan.serry.org

A static portfolio site: plain HTML, CSS and JS, no build step, no dependencies,
served straight off GitHub Pages. `index.html`, `style.css`, `main.js` and
`media/` are the whole site. `bronnen/` is source material (photos, notes) and
does not ship.

Run it locally with `python3 serve.py` (untracked, gitignored) and open
`http://localhost:8000/`. **Do not use `python3 -m http.server`** -- it caches,
and a `?v=` on the document does not bust `style.css` or `main.js`, which is
where the changes always are.

## The rule that keeps getting broken: no viewport height on a phone

**Never size anything on this page from the viewport height.** Not `vh`, not
`dvh`, not `svh`, not `lvh`, and not a `(max-height: ...)` or `(min-height: ...)`
media query at a phone width.

A mobile browser grows and shrinks its layout viewport as the address bar hides
and reappears. Measured on the iPhone 16e in Chrome for iOS: **663px with the
bar, 763px without**. Every CSS viewport unit follows that, `svh` and `lvh`
included, even though those two exist precisely to hold still. Anything sized
from the height therefore changes size mid-scroll, and because a change high up
the page moves every section under it, the reader's content slides out from
under their thumb while they are reading it -- or, in the projects section,
their cards jump away and read as having disappeared.

Two separate instances of this have been found and fixed, both by measurement:

| Date | Culprit | Effect |
|------|---------|--------|
| 2026-09-05 | `.portrait { height: min(58vh, 560px) }` | 385px vs 443px; everything below About moved 58px |
| 2026-09-05 | `@media (max-width: 560px) and (max-height: 700px)` on the hero | the block switched on and off across the 700px threshold; the memoji went 118px to 178px, the hero outgrew its `min-height` and everything below moved 38px |

**What to do instead.** `main.js` measures the height once at load and writes it
to `--hero-h` on `:root`, plus a `data-short` attribute on `:root` for the
short-phone breakpoint. Both are re-measured only when the *width* changes (a
rotation or a resized desktop window), never on a height change -- a height
change is the toolbar, and reacting to it is the bug. Size off `--hero-h`; gate
short-phone rules on `:root[data-short]` inside a width-only media query. See
`setHeroHeight` in `main.js`.

## The other half of the same rule: never read `window.innerWidth`

On iOS, `window.innerWidth` and `window.innerHeight` are the **visual** viewport.
Pinch to zoom and `innerWidth` falls from 390 to whatever slice of the page is
on screen, and a `resize` event fires for every step of the gesture. So a width
gate written against `window` mistakes a pinch for a rotation: it re-measures,
writes the zoomed height into `--hero-h`, flips `data-short` with it, and the
hero collapses a couple of hundred pixels with the whole page jumping up behind
it -- reported on 2026-09-05 as "the projects disappear when I zoom".

Read `document.documentElement.clientWidth` / `clientHeight` instead. Those are
the **layout** viewport: they ignore the pinch completely, and they still follow
the address bar, which is fine because the width gate throws that away anyway.
`layoutW()` / `layoutH()` at the top of `main.js` are the only sanctioned way to
ask how big the viewport is.

Width-only media queries are fine and are used throughout.

One height query is deliberately left in place: `@media (max-width: 1023px),
(max-height: 699px)` on the dossier panel, and the matching
`(min-width: 1024px) and (min-height: 700px)` in `main.js`. Both are safe
because the width half already decides the outcome on any phone -- 390px is
under 1024 whatever the toolbar does -- so the height half can only ever fire on
a deliberately resized desktop window. Check that reasoning before adding
another.

## `.sr-only` must clip, not hide

`overflow: hidden` on a 1px box holding a whole sentence on one line makes a
real scroll container with ~300px of hidden content. There were twelve of them:
one inside the full-card `<button class="proj-open">` on every project card --
the only scrollable elements on the entire page, sitting exactly where a thumb
lands -- and one heading inside every dossier. A sideways drag on a card goes
into that 1px box rather than the page.

`overflow: clip` clips identically and creates no scrollport, which is the whole
reason the value exists. The rule keeps `overflow: hidden` on the line above it
as a fallback. Anything visually-hidden added later must do the same.

## Testing a phone layout without a phone

`resize_window` silently does nothing on a maximized Chrome window. Serve a
one-line harness instead -- `diag.html` is the gitignored slot for it:

```html
<iframe id=f src="/index.html" style="width:390px;height:763px;border:0"></iframe>
```

Same origin, so the parent can script into `f.contentWindow`. That gives a real
390px layout viewport: media queries, `position: fixed`, sticky and scrolling
all behave.

To hunt a toolbar bug, snapshot every section's document `top` and `height`,
change only the iframe's height, and diff. **The order matters.** Load at
`663px` and *then* grow to `763px` -- that is what a real phone does, because
the bar is up when the page loads and `--hero-h` gets pinned to the small value.
Testing the other way round pins `--hero-h` to 763, whose `min-height` is
generous enough to absorb the content change, and the diff comes back empty
while the phone is still broken. That mistake cost a round.

Set `d.documentElement.style.scrollBehavior = 'auto'` inside the iframe before
measuring; `html { scroll-behavior: smooth }` makes every programmatic scroll
asynchronous and every reading wrong.

**Restyling the `<iframe>` does not fire `resize` inside it.** Measured: five
size changes, `fired: 0`. So resizing the frame tests the CSS only -- every
media query and every viewport unit -- and never touches the JS resize path. To
test that, dispatch it yourself: `w.dispatchEvent(new Event('resize'))`. A pinch
is simulated the same way, by shadowing the visual viewport and leaving the
layout one alone:

```js
Object.defineProperty(w, 'innerWidth',  { configurable: true, get: () => 183 });
Object.defineProperty(w, 'innerHeight', { configurable: true, get: () => 311 });
w.dispatchEvent(new Event('resize'));
```

(`delete w.innerWidth` afterwards leaves it `undefined` -- they are own
properties of the window, not inherited. Redefine it back, or reload.)

## What is allowed to hide a project card

**This was the phone bug.** Four rounds went into layout before the cause turned
out not to be layout at all.

The deck's rAF loop writes `visibility: hidden` inline on every card it has not
dealt yet, and `disable()` clears it. That is the "hidden until you scroll past
a section" behaviour, and it hides precisely *the cards under the first* -- so
when disappearing cards are reported, **read `deck-on` first** and disbelieve
every other theory until it is ruled out.

The loop is supposed to be desktop-only. It was not, because of who is allowed
to start it:

```js
stage.addEventListener('pointermove', e => { ...; schedule(); });
stage.addEventListener('pointerleave', () => { ...; schedule(); });
```

`enable()`/`disable()` add and remove the scroll and resize listeners, but those
two are registered once at module level and never removed. On a phone the deck
never enables -- and a finger landing anywhere on the stage still reached
`schedule()`. One `frame()` then ran against a track with no `.deck-on`, where
`track.offsetHeight === stage.offsetHeight`, so `travel` is **0**, progress is 0,
`active` is `HEAD` (1), and every card but the first is written
`visibility: hidden`. Nothing ever clears it, because `disable()` early-returns
on `!on`. Deterministic, not geometry-dependent: it happens on the first touch,
every time.

Measured at 390px with the guard removed: card 1 `--op: 1.000`, cards 2-6
`--op: 0.000` + `visibility: hidden`, `deck-on: false`. With the guard: nothing
written at all.

The fix is one condition, at the single choke point every caller goes through:

```js
function schedule() { if (on && !raf) raf = requestAnimationFrame(frame); }
```

plus `cancelAnimationFrame` in `disable()` -- a frame queued just before the
deck is turned off would otherwise land after the cleanup and write the fan
straight back onto cards that are no longer in a fan.

**If you add another entry point to the deck loop, route it through
`schedule()`.** Calling `frame()` directly from an event handler puts this bug
back.

A second, milder one lived next door: `.deck-stage .proj.is-flown { opacity: 0 }`
was not scoped to `.deck-on`. It exists so the original does not show through
beneath the copy that flies to the dossier -- but nothing flies on a phone, so
there it only set the card you opened to `opacity: 0` for the life of the
dossier. Now `.deck-stage.deck-on .proj.is-flown`. `fly` in main.js and the
deck's `enable()` are gated on the same two queries (wide, and not
reduced-motion) and `data-projects` never changes from `grid`, so the two cannot
disagree.

Net: on a narrow viewport there is now no CSS rule and no JS path that can make
a project card invisible. Verified at 390px -- deck off, a `pointermove` on the
stage changes nothing, and a card stays `ok` through a full dossier open and
close. Desktop verified unchanged: four cards dealt, `3:OP0(is-flown)` on open,
back to four dealt on close, scroll position unmoved.

## Reading real numbers off the phone

`http://<mac-ip>:8000/?diag` serves `index.html` with a probe pinned to the
bottom of the screen. It is injected by `serve.py`, so the plain URL is
untouched and nothing reaches the published site. **`serve.py` is untracked** --
the probe lives on the dev machine only, and this section is the record of what
it does, so it can be rebuilt if the file is lost. It shows the layout viewport and the range of heights it has
seen, the visual viewport and its pinch scale, `window.inner*` beside them so
the two can be compared, `--hero-h`, `data-short`, the resize count, the
document height and the document offset of the projects section.

It also reports `deck-on`, whether the body is currently pinned by the dossier
lock, and a per-card state line -- `1:ok 2:VIS(inline) 3:OP0(is-flown) ...` --
so an invisible card names the mechanism that hid it instead of leaving it to be
guessed.

Three things are logged in red, each with the viewport it happened at: the page
moving 3px or more (`MOVED`), the scroll position teleporting more than 250px
between two frames (`JUMPED`), and any change to the card state line (`CARDS`).
The middle one matters: a scroll that jumps looks exactly like the layout having
shifted, but the layout is untouched, so watching geometry alone reports
nothing. A screenshot of that panel is a complete bug report. Ask for one before
changing any CSS -- several rounds of this class of bug were spent on mechanisms
that could not be reproduced in desktop Chrome.

## Chrome-extension traps when verifying an edit

- `serve.py`'s `no-store` does not stop Chrome's **in-memory** cache. A CSS edit
  needs `link.href = 'style.css?v=' + Date.now()`; a `main.js` edit cannot be
  swapped that way at all and needs a real hard reload (`cmd+shift+r`).
- A tab the extension is not actively painting **freezes its animation clock**.
  Transitions and WAAPI animations sit at a fixed intermediate value forever, so
  screenshots catch half-faded scrims and a fully frozen renderer makes
  `Runtime.evaluate` time out. Force a paint (a scroll or hover) before reading.

## Images

`sips` does not rotate pixels -- it copies the source's EXIF `Orientation` tag
-- and `cwebp` ignores that tag, so iPhone photos ship sideways even though
every preview along the way looks right. Bake the rotation in with
`PIL.ImageOps.exif_transpose` before handing the file to `cwebp`. Only the final
`.webp` tells the truth.
