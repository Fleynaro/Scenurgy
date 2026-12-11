# Player world entry

[Browser client](../README.md) · [Terrain implementation](../terrain/README.md) ·
[World storage](../world/README.md)

[The player document](../world.html) is separate from the cold menu, fixture probe and Studio.
The first supported player flow submits a seed to the actual upland World coordinator and then
opens a movable terrain viewer. The viewer loads lazily and reports visual versus native
contact readiness separately. The player can stop during startup or leave once resources are
active; a retired attempt must not install buffers or write into the next view.

Save records the committed World into one explicit local slot. Continue verifies the archived
root and replays its event and receipt prefixes as a fresh continuation timeline without a
second generation call. Camera motion is presentation, not World state. This first entry does
not write checkpoints from a fork or claim crash-safe automatic World persistence.

This is bounded terrain exploration, not the full Stage 1 playable release, ten ready presets,
or character traversal. The public menu/browser tests cover the actual launch path and
rendered state rather than checking only a URL or a synthetic readiness flag.
