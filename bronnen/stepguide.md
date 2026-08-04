Part 1 — Create the Memoji
Step 1

Create your Memoji on your iPhone.

Don't use Memoji stickers.

Instead:

Messages
↓

Open a conversation

↓

Tap the Memoji button

↓

Record a Memoji video

The article specifically uses the video, because the stickers only give a handful of poses.

Step 2

Record the correct motion.

This is probably the most important step.

Don't move randomly.

Instead:

keep your eyes looking at the camera
keep your distance from the phone constant
slowly rotate your head in a circle
finish where you started

Imagine your head tracing the edge of a hula hoop.

        up

↖        ↗

left          right

↙        ↘

      down

The article explains why this motion works much better than trying to look directly at the cursor.

Step 3

Record several takes.

The author mentions needing dozens of attempts before getting one that looped well.

The first and last frames should look almost identical.

Step 4

Trim the end.

Apple automatically plays a reset animation.

Pause briefly before stopping the recording, then trim off the reset so the video loops smoothly.

Part 2 — Extract every frame

Now you have:

memoji.mov

The author initially tried FFmpeg.

Don't.

It loses the alpha channel because FFmpeg couldn't properly preserve Apple's transparent HEVC video in this workflow.

Instead he eventually wrote his own extraction tool.

Step 5

Use the Swift tool from GitHub.

The article links directly to:

uPVC

which exports

frame-1.png
frame-2.png
frame-3.png
...

while preserving transparency.

Part 3 — Reduce the number of frames

Suppose you end up with

315 frames

You do not keep all of them.

The author discovered that using every third frame looked almost identical.

So:

1
4
7
10
13
...

instead of

1
2
3
4
5
6
...

This immediately cuts the data size by about two thirds.

Part 4 — Compress the images

Now you have maybe

105 PNGs

Unfortunately they are huge.

The author converted them to WebP.

Result:

65 MB

↓

4.6 MB

↓

868 KB

after additional lossy compression.

So your folder becomes

frame001.webp
frame002.webp
...

frame105.webp
Part 5 — Build the React component

Now forget about video.

The author abandoned the video approach because scrubbing through compressed video with currentTime was too slow and jittery in Chrome.

Instead:

mousemove

↓

calculate cursor angle

↓

choose frame

↓

display frame

No video.

Just images.

Part 6 — Preload everything

On page load:

load center frame

↓

show it immediately

↓

download remaining frames

↓

enable interaction

This prevents visitors from staring at a blank avatar while all the images download.

Part 7 — Fallback

If the images don't finish downloading within about five seconds:

Cancel remaining downloads

↓

Keep the center frame

The visitor still sees a normal profile picture instead of a broken animation.

Part 8 — Map the mouse to frames

Conceptually:

mouseX = -1 → +1
mouseY = -1 → +1

↓

convert to angle

↓

frameIndex

↓

display image

You are effectively treating your image sequence as a manually controlled animation timeline.

Part 9 — Add smoothing

Don't instantly jump from frame 15 to frame 90.

Instead:

currentFrame += (targetFrame-currentFrame)*0.1

This makes the head feel like it has weight.

Final result
User moves mouse

↓

Mouse position

↓

Target angle

↓

Nearest frame

↓

Display image

↓

Looks like 3D