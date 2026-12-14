# Snakes

[Animals](../README.md) · [Undulation](../../animations/animals/snakes/README.md)

[Construction](index.ts) follows a finite 32-link axial path in metres
(+Z towards the snout). Width, taper, crest relief, hood spread, rattle,
fangs and jaw shape are independent of scale pattern. The scale field
is sampled in longitudinal coordinates, not an imported texture. Eight
batched regions retain their own optical addresses, as do the eyes,
rattle segments, fangs and forked tongue. The eye-closing channel is
available for stylized characters only. Natural motion scores do not blink.

Open `/models.html?model=animals%2Fsnake` and compare the body shapes
in Motion. Near / mid / far reduce rings and samples and discard the fine
rattle at distance; the axial skeleton and belly supports do not change.
See [limits and coordinate frame](../anatomy/README.md). Collision is
only a static trunk proxy; the solver does not prevent self-intersection.

## Gallery reference

![Snake: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=animals%2Fsnake`): 24,096 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Snake · Ball python**

![Snake, Ball python, rendered in the asset inspector](../previews/hd/snake.jpg)
