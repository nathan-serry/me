# nathan.serry.org

A static portfolio site: plain HTML, CSS and JS, no build step, no dependencies,
served straight off GitHub Pages. `index.html`, `projects/<slug>/index.html`,
`style.css`, `main.js` and `media/` are the whole site. `bronnen/` is source
material (photos, notes) and does not ship.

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
one inside the full-card `<a class="proj-open">` on every project card --
the only scrollable elements on the entire page, sitting exactly where a thumb
lands -- and one heading inside every dossier. A sideways drag on a card goes
into that 1px box rather than the page.

`overflow: clip` clips identically and creates no scrollport, which is the whole
reason the value exists. The rule keeps `overflow: hidden` on the line above it
as a fallback. Anything visually-hidden added later must do the same.

## Every project is a real page

Each project has its own document at `projects/<slug>/index.html` -- its own
`<title>`, description, `og:` tags and canonical URL, indexable and shareable.
**That file is the only copy of the dossier text.** `index.html` holds none of
it; the overlay on the homepage fetches the `.dsr` article out of that page with
`fetch` + `DOMParser` and drops it into the panel. One source, two ways to read
it.

The card's full-card door is an `<a class="proj-open" href="/projects/<slug>/">`,
not a button. So the pages are crawlable, a cmd-click opens one in its own tab,
and the site still works with the script off. `main.js` intercepts the plain
left click -- modified clicks are left alone -- and opens the overlay instead.

Three consequences worth knowing before touching this:

- **`fetch` means the site no longer runs from `file://`.** `serve.py` and
  GitHub Pages are both fine. The fetch is warmed on `pointerenter`, on
  `focus` and on `pointerdown`, all of which beat the click, so the panel is
  normally already parsed when the flight starts. It is never waited on: the
  card flies immediately and the panel fills when it fills.
- **Paths inside a dossier must be absolute** (`/media/...`). The same markup is
  rendered at `/` in the overlay and at `/projects/<slug>/` on its own page, and
  a relative path cannot be right in both.
- **The card markup exists twice**: in the fan in `index.html` and in the rail
  on the project page. Title, summary and tags. Edit one, edit the other -- it
  is the one duplication the no-build rule leaves behind.
- **`makeFlier` takes the door off the copy.** The flying clone is a full copy
  of the card, so it carries a copy of the `<a class="proj-open">` that covers
  it, and it flies at `z-index: 950` with nothing over it. A second click during
  the 620ms out or the 800ms home would follow that href and navigate away --
  losing the overlay and the scroll position where before it did nothing at all,
  because the element used to be a `<button type="button">`. The clone parks in
  the rail where `.dsr-cardwrap .proj-open { display: none }` would have covered
  it and the wrap's own handler does the closing, so the link has no job in
  either half of the flight: `f.querySelector('.proj-open')?.remove()`.

### The URL, and the one thing it breaks

Opening pushes `/projects/<slug>/` with `history.pushState`. Nothing closes the
dossier directly: the close button, the scrim, the parked card and Escape all
call `requestClose()`, which walks history back, and `popstate` is the single
place the panel is taken down. That is why the browser's own back button and the
close button cannot disagree, and why the phone's back-swipe works.

**`history.scrollRestoration` has to go to `manual` while a dossier is open.**
The page does not move -- it is sitting behind a scrim at the offset the reader
left it at -- but on the way back the browser restores the *recorded* offset for
that entry anyway. Measured on 2026-09-05: closing from the fan at 3631 put the
page back at 2692, a 939px jump on a page that never scrolled. It is set to
`manual` when the entry is pushed and put back to its previous value in the
close path's `done()`, so nothing outside that window is affected.

### One way out, one place

The overlay's close button sits top right, 26px below the top of its sheet and
34px in from the right; narrow it moves to 16px and 20px. The back link on a
project page holds **the same two numbers**, measured from the bottom of the nav
and from the page's own margin -- which is 6px (4px narrow) wider than the
button's inset, hence the negative `margin-right`. Verified at 1400, 1024 and
390px: identical on both axes at every width.

Wide it is sticky at exactly the offset it already has in flow, so it does not
jump when the page scrolls. **Narrow it is not sticky, and must not be.** Under
1000px the nav is `height: auto` and genuinely grows -- `.nav-links.open` wraps
into it as a full-width row -- so `--nav-h` is not the nav's height there and no
fixed sticky offset is right in both states. A page is not a modal: the nav, the
browser's back button and the phone's back-swipe are all still there once the
link has scrolled away.

And the card in the rail is the door you came through in both: in the overlay
`.dsr-cardwrap .proj-open` is `display: none` and the wrap's own click handler
closes; on the page `.dsr-page .dsr-cardwrap .proj-open` puts it back, pointed
at `/#projects`, and the link does the work itself. Three ways out, one gesture
each, in the same two places on both.

### The page form of a dossier

`.dsr-page` is the same two columns the overlay has -- card in the rail, dossier
beside it -- laid out as a document: no scrim, nothing fixed, nothing animating,
the whole thing scrolling as one, and the rail sticky so the card rides along.
It reuses the overlay's own `.dsr-rail` / `.dsr-cardwrap` / `.dsr-panel` rules
and overrides the handful that assume a fixed sheet.

The overlay's narrow block is `@media (max-width: 1023px), (max-height: 699px)`
and it reaches those classes on the page too. Its height half is harmless in a
sheet that fills the screen, but on a page a short desktop window -- 1400x600 is
an ordinary split screen -- gets the phone layout at a desktop width. So
`.dsr-page` restates its wide layout inside a `(min-width: 1024px)` query, and
**that restatement has to answer every declaration in the narrow block, not just
the `display` pair.** The two that were missed were both visible: `.dsr-rail`
took the block's 24px of side padding and drew the card at ~282px inside a 330px
column, and `.dsr-rail-idx` fell from absolutely placed above the card to static
*below* it, because `.dsr-rail-note` follows `.dsr-cardwrap` in the DOM. Add a
rule to the narrow block, add its answer here.

`.dsr-rail-title` is the one that cannot simply be switched off. It is the
page's only `<h1>`, and `display: none` takes it out of the accessibility tree
as well as off the screen -- leaving a document whose first exposed heading is
the card's `<h3>`, with the dossier's `<h2>` after it. Wide, the card carries
the title visually, so the heading only has to stop taking up room: it gets the
`.sr-only` treatment instead, `overflow: clip` and all.

Everything else in the block is width-only, and no viewport height in any form:
these pages are read on the same phone with the same moving address bar.

### The theme now has to be remembered

The site is more than one document, so a theme chosen on the homepage has to
survive the walk to a project page. `main.js` writes it to `localStorage` and
**every `<head>` carries a two-line boot script** that applies it before first
paint -- setting it from `main.js` would show a frame of the wrong palette. A
new page without that script blinks.

## Two columns line up on the cap line, not the box

`.sec-label` and `.sec-body` share a hairline and start their content on the
same pixel -- and the type still did not line up. Cap height sits a fixed
fraction below the top of a line box, so the larger the type the further down
its caps land: measured on 2026-09-05, **8.71px into the 44px section title
against 5.63px into the 15px label**, which the 20.5px row of the number box
centres its word inside. The label's caps therefore started **3.07px above** the
title's, in every section on the page.

`.sec-label` is nudged down by the difference inside a `(min-width: 720.02px)`
query -- the same width at which `.sec` stops being two columns, so the
correction and the layout it corrects switch together. **`720.02`, not `721`.**
`.sec` collapses at `(max-width: 720px)`, and viewport widths are fractional at
any zoom other than 100% and on a fractional-DPI display, so `721` leaves
720.01-720.99 in a gap where the layout is two columns and the correction is
not applied -- the misalignment back, at exactly the widths nobody tests.

**The nudge is `padding-top`, never `transform`.** The hairline over each column
is that column's own `border-top`. A transform takes the border with it, so
correcting the type by 3px pushed the label's half of the shared line 3px down
and broke the one alignment that was already perfect -- reported immediately,
and rightly. Padding sits inside the border: the line holds, the content moves.
Verified across the six 44px sections: hairlines 0.00px apart, caps 0.05px.

**Contact is the seventh, and 9px is the wrong number there.** Its title is
`.cta-title`, `clamp(48px, 6vw, 84px)`, not 44px, and the drop to the cap line
scales with the type -- so the flat nudge left the label's caps **4.59px above**
the title's at 1400px and wider, worse than the 3.07px it was added to remove.
The size is fluid, so the correction has to be too: `#contact .sec-label` gets
`calc(0.16278 * clamp(48px, 6vw, 84px) - 0.083px)`, the same clamp the title
uses, fitted to the two ends of its range. Measured at 730, 800, 900, 1000,
1100, 1250, 1400 and 1710px: worst case 0.25px, hairline 0.00 throughout.

If another section's title stops being 44px, it needs the same treatment. The
9px is a constant for one type size, not a section rule.

**Measure with `M`, not with the whole line.** `actualBoundingBoxAscent` over
`MY TECHNICAL TOOLKIT.` comes back ~1.1px taller than over `MY`, because round
letters overshoot the flat cap line by design. Sampling the full string reports
a misalignment that is not there and hides one that is.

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
