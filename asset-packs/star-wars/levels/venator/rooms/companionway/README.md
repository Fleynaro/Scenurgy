# Venator · Crew Companionway

## HD inspection

![Lit treads leading between the two guard posts to an upper landing](../../hd/venator-companionway.jpg)

**Venator · Crew Companionway** · LOD 0 · 4,570 triangles · 15 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Compartments and measured costs](../README.md) · [Builder](index.ts) · [Inputs](../../passages/controls.ts)

![Illuminated stair nosings leading to the service landing](preview.jpg)

`buildVenatorCompanionway(lod, edits)` draws on the raised access and paired illuminated stair studies. `rise` (1.3–2.2 m, default 1.9) divides evenly among `treads` (13–18, default 14); each tread has a 310 mm going, 170 mm maximum rise and a dedicated solid contact. `spread` (2.4–4.8 m, default 3.4) controls the clear stair and the gap between independently tagged guards. **Short flight** reduces the rise and expands the approach. The service platform terminates here. Reaching the command bridge requires the separate lift.

Native camera: `venator-companionway 0 -1.2 1.4 -9.14 .7 2.47 .6 1.17`.
