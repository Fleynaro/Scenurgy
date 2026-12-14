# Venator · Shipboard Relay Hall

## HD inspection

![Central relay column with separate illuminated bands](../../hd/venator-relay-hall.jpg)

**Venator · Shipboard Relay Hall** · LOD 0 · 6,114 triangles · 13 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Compartments and measured costs](../README.md) · [Builder](index.ts) · [Inputs](../../passages/controls.ts)

![Tall service trunk with induction bands and flanking strip lights](preview.jpg)

`buildVenatorRelayHall(lod, edits)` interprets the vertical equipment hall in room 2. Its function is a design interpretation, not an official name. The tapered plinth and trunk keep the same physical contours at every LOD. `radius` (0.72–1.75 m, default 1.25) changes the central column. `ribs` (8–22, default 14) controls radial equipment stations, `tiers` (2–9, default 6) controls independent luminous collars and readouts, and `iris` sizes the ceiling collector around the trunk. **Auxiliary relay** uses a narrower column, fewer bands and a warmer lens colour.

Native camera: `venator-relay-hall 0 2.4 2.42 -8.55 0 2.8 1.8 .91`.
