# Death Star · Hangar

## HD inspection

![Marked landing area and stepped platform inside the open flight bay](../hd/death-star-flight-bay.jpg)

**Death Star · Hangar** · LOD 0 · 13,792 triangles · 12 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

![Twin crew doors, apron, gantries and inspection platform](apron.jpg)

The two small rear doors lead to the crew network. The rounded open rim in the
opposite wall is an **air-side aperture**, not a third Levels socket. The side
wall is built around a glass seat for a separate [overlook](../overlook/).
`buildFlightBay(lod, edits)` returns `sockets`, `window`, `rows`, the intact
geometry and contact, and the optional survey. Each array entry in `rows` has
a matching downward-facing `station.cradle.<row>.<column>` attachment between
two clamp toes. These are **empty saddles**, not parked vehicles.

The [33 fields and exact numeric domains](index.ts) include the common
[material controls](../assembly/README.md#finishes-and-capture). Dimensions
are metres. Width × depth × height defaults to 52 × 42 × 20. At the rear
(−Z), `pitch` separates the two 4.2 × 3.8 m thresholds; at +Z, `cheek` and
`corner` shape the rim. `west` flips the window wall; `upper` is the adjoining
floor height (7.2), not the sill height. `window` is the fraction of depth
glazed; `sill`, `glassHeight`, and `panes` shape its frame.

`bridges` × `seats` sets the number of suspension points. `drop` measures
from the soffit to each receiver. `lamps` and `panels` control wall repeats.
The stripe count and clear lane use `stripes` and `lane` (half-width).
Set `platform` to false to clear the inspection point. Otherwise `size`,
`centre` (along Z), `steps` and `rise` construct four actual stair flights;
the upper walking surface is at `steps × rise`.

![Air opening viewed from inside](gate.jpg)

![Service berth: mirrored wall, eight empty receivers, no dais](alternate.jpg)

LOD0/1/2: 13,792 / 8,480 / 4,824 triangles. Distant views simplify truss
webs, lamp clusters and controls while retaining the 1,612 contact faces.
See [capture recipe and tests](../assembly/README.md#finishes-and-capture).
