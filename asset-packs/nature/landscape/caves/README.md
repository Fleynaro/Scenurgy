# Subtractive dry gallery

[Landscape](../README.md) · [Implementation](builder.ts) · [Boundary verification](readback.ts) · [Integration and physical tests](../../../../tests/integration/nature/landscape-cave.test.ts)

The transported patch replaces part of an admitted 64 m bank. It is not a positive arch
on top of a closed hillside. The original immutable bank and the cut travel separately;
the receiver resolves the excluded face numbers against the original geometry. A caller
that renders the uncut indices **and** the gallery has not installed this feature.

## Permission, clearance and work

- Ask [the survey](survey.ts) only for authorised cells with a complete list of protected
  columns (closed tile-local XZ rectangles, in metres). Unknown, flooded, malformed or
  occupied contexts are not grounds to invent an opening. A deterministic sparse hash
  suggests candidates for background scenery; it is not a hard requirement solver.
- Use one pinned height + water potential, both in millimetres, for the source tile and
  every read. Twelve orientations and offsets fit with at least 8 m border clearance.
  Optional cardinal constraints narrow that search. Each proposal reads at most 9 × 21
  stations on the shared 2 m lattice. The minimum height over every retained roof
  triangle and maximum potential at all stations bound the entire affine bank. Reserve
  headroom, at least 0.7 m of stone above the crown and a dry floor even at the deep end.
  Fail if the approach would drop by more than 5.2 m over 16 m. Never flatten the hill.
- A [stone mesh](stone.ts) joins the original collar vertices and their albedo to the
  clear approach. The 16 × 16 m retired area sits strictly inside the bank. The floor
  falls a further 24 cm along a scalloped chamber. A concave lintel joins the crown
  without a cap at the opening; the terminal wall closes the far end. Five independent
  index ranges distinguish approach, arch, vault, floor and endwall in one indexed draw.
  Position welding crosses shading/slot splits. This is not a signed World edit, a route
  certificate or a substitute for independently proving Semantic Vision ownership.
- The 8/16/32 bank editions use 6/10/16 arch segments and 6/12/24 gallery spans with
  identical station frames. The reader admits at most 1,024 vertices, 1,536 triangles,
  128 excluded faces and five full array buffers without hidden storage; it recovers
  the exact ordered removed set and verifies every new internal edge cancels in opposite
  orientation. It does not certify self-intersection, watertightness of the larger World
  or that an arbitrary third-party mesh preserves a walkable route.

**What if?** An exposed shelf and an inland hillside can admit the same primitive,
whereas an overlying perched lake or protected room must force a different witness or
no result. This implementation is one blind gallery, not a multi-floor network or a
guarantee of any quota. For stacked solid fields use the independent
[volume solver](../../README.md). The geometry tests probe undersides and malformed
transport, untouched source triangles, alternative placements, signed held-out seeds,
native capsule entry and return, obstruction at the terminal wall, open sky, roof and
support. Reproduce with `npm exec -- vitest run tests/integration/nature/landscape-cave.test.ts`.

## Inspection

Use the parent page's Babylon lighting, white ground PBR and seed 41017 in cell (3,−1).
Pass the projected bank colors to the builder. Target the arch centre at floor +1.58 m
from (transverse, station, elevation) (0,5,ramp+1.65), (−7,1,landing+9) and
(0,28,gate floor+1.62). For the interior look from (0,18,gate floor+1.60) toward
station 34. The measured four views at each level (640 × 360, Chromium/SwiftShader)
use 118 / 330 / 942 patch triangles, or 518 / 1,122 / 3,238 triangles together
with the remaining bank. The isolated buffers take 20,348 / 37,492 / 96,188 bytes
including vertex colors (excluding the transported cut list). The opening reads through
to daylight in reverse and the interior closes in front. The approach still has a clear
graded footprint, particularly at the coarsest level; the matte interior lacks high
frequency surface detail. This is a desktop geometry inspection, not mobile validation.

## A measured pad instead of a signed bank

[gradedGallery](builder.ts) shares the very same section, shoulder, lintel
and vault algorithm with the signed cut. It accepts an explicit nonnegative
crown over a zero-elevation graded collar in the canonical 16 m + 24 m frame.
Both outer lateral edges must meet that collar. The first row splits at the
walking strip instead of inheriting the coarse tile's three front samples:
otherwise a shoulder can interpolate across the first part of a short ramp.
This helper does **not** claim permission to retire existing soil. Its
[settlement caller](../../../settlement/builders/site/README.md#graded-excavation)
owns that joint, the final metric fit and the independent physical readback.
