# Jedi Temple · Council Seat

## HD inspection

![Council seat with a red cushion and separate dark base](../../hd/jedi-temple-council-seat.jpg)

**Jedi Temple · Council Seat** · LOD 0 · 1,120 triangles · 7 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Parameters, defaults and limits (first 14 rows)](../README.md#controls) · [Chamber](../council/README.md) · [Implementation](index.ts)

![Independent council seat](seat.jpg)

Use `buildCouncilSeat(lod, edits)` or search for `jedi-temple-council-seat`. Both chambers call this builder's fabrication method directly into the room material batches. The free chair has a `star-wars:templeTower.seatMount` plug at floor centre. Its front is −Z, back +Z, and +Y is up.

The plinth, dark intermediate shell, pad, back support, upholstery, left and right arms and trim are separately selectable. Cross sections use `seatWidth`, `seatDepth`, `seatBase` and total `seatBack` in metres. The lower back moves forward with increasing `seatRake`. `seatCurve` interpolates from sharp corners to a rounded cradle; `armFlare` broadens the shoulders and tips. Zero `armRise` removes both arms. The back must reach at least plinth + 0.32 m + arm rise. `stone`, `metal`, `upholstery` and `polish` control the finishes. The retired ambient fill input is accepted only for compatibility. LOD changes loft resolution and removes trim before simplifying the main silhouette. [Measured costs and tests](../README.md#construction-and-lod-evidence).

![Council seat, Wing seat and Low cradle](presets.jpg)

The three recipes use independent edits, not a chair-style switch. The free-chair camera is at (1.25, 1.13, −2.03) looking at (0, y, 0), FOV 0.74. Target y is 0.65 m for **Council seat**, 0.59 m for **Wing seat** and 0.39 m for **Low cradle**.
