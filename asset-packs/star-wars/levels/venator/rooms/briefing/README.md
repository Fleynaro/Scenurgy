# Venator · Briefing Room

## HD inspection

![Low briefing table and perimeter displays beneath the light panels](../../hd/venator-briefing.jpg)

**Venator · Briefing Room** · LOD 0 · 5,432 triangles · 17 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Compartments and measured costs](../README.md) · [Builder](index.ts) · [Inputs](../../passages/controls.ts)

![Meeting table, fixed seating, observation panes and instrument bank](preview.jpg)

`buildVenatorBriefingRoom(lod, edits)` interprets the supplied room 3 study. The name describes its apparent function, not an asserted official room name. The shell centres the table between the fitted work ledges. `seats` (0–6 per side, default 3) distributes individually tagged seats beside `table` (3–7 m long, 5.8 m default). A minimum pitch protects adjacent seats on a short table. `monitors` (1–5, default 3) controls display group and side-panel repetitions. `displayGlass` opens the port wall into real glazed bays by default. Set it false for **Closed briefing**. `sill`, `opacity` and `tint` address the observation panes independently of enamel. The rear entrance stays clear; the room does not require an exterior backdrop.

Native camera: `venator-briefing 0 4 2.5 -6.8 -2 1.5 4.7 1.1`.
