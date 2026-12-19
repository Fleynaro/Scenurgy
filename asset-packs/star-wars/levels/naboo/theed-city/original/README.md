# Theed · source-registered assembly

The original plan and the experimental Canal Quarter are two **different**
compositions. This layer never chooses left/right or relocates a building
from the seed. Every span, opening, weir and roof is registered in the
same survey frame. The alternative composition can still reroute at the
octagonal junction. They share the material and construction compiler,
architectural details, and native Levels anchors.

## Registration and evidence

+X is east (screen right), −Z is north (screen top), +Y up. We centre on
(4406, 0, −1412) source units without a mirror. Physical scale is explicit:
default 40 units per metre, not a claim that the GLB expresses metres.
For example, the two 162-unit door leaves at the western gate span 8.1 m
together. Changing measurement scale moves *all* related parts.

The typed schedules are **architectural measurements**. A floor record
is an address, width, transverse travel and optional taper offsets. The sign
of travel distinguishes a ceiling from paving. A masonry record gives a
frontage bearing, station, width, height and offsets of the upper corners.
Both can introduce a different wall or deck thickness on reconstruction.
No glTF reader, model geometry, original materials, textures, authored
normals or lighting are shipped. No source triangles are loaded at runtime.

[survey.ts](survey.ts) documents the double-leaf, lift and glazing interpretation.
[registers.ts](registers.ts) is the independent deck, ceiling and wall construction API;
[portal.ts](portal.ts) builds a working sliding frame from a threshold; [dressing.ts](dressing.ts)
contains reusable finish pieces. The envelopes are newly fitted to source
measurements; the direction, motion and timing of each interaction are
authored. A GLB classification such as func_door is not its game script.

Do not conflate projected footprint coverage with playability. A continuous
slab may be closed by glass, a door or another wall above the footprint.
Likewise an isolated patch in the lower plan may be connected by a ramp or
a bridge higher up. Aperture anchors alone are not a navigation mesh.

## Editing an existing installation

Use `buildOriginal({ door: 1, units: 40, seed: 73 }, "high")` to obtain
the same registered layout as the reference card. The `door` value in
[0, 1] is the initial state of all sliding leaves. Once in Models, each
installation has its own local control path. Neither the visibility LOD
nor the planting seed selects the alternative street plan. Near/Middle
material swatches are generated in memory. Their mineral flecks are
colours, not a proxy for light direction. With zero grain or Far the
renderer can draw the same masonry with stock tint alone.

The architectural schedules are keyed by district and finish. Editing a
record is a local dimensional change, not the insertion of hand-authored
faces into a compiled mesh. A trailing tuple `[n, dx, dy, dz]` means that
the authored shape is installed **n times**, first at its own station,
then at each increment. For example, stairs specify rise and pitch in
source units; no mesh file is copied per tread. Width and vertical travel
remain signed/typed as documented in [schema.ts](schema.ts).

For other levels use `facade` and `platform` in a local `Jig` (metres,
not original source units), or the small `portal`, `blindGate`, `cheek`,
`watchDrum`, `hipRoof`, `cupola` and garden builders. These functions
add to the caller's Mason, so every repeated kit member should have its
own stable semantic name. No stock geometry, sky, or light map is read
from outside the engine. A district boundary does not clip shared walls.

## Explicit differences from the source

- The old level's sky cuts do not provide backs for every visible building.
  Four tapering tower returns provide a rear silhouette. These returns are
  visual-only and deliberately do not introduce extra traversable rooms.
- The monumental double panel at X=7394 is a fixed termination, unlike the
  fifteen operating apertures. Its measured meeting gap is covered by a
  separate stile. The static lift has the correct rest height; no invented
  travel time, mission trigger or game-specific script has been attached.
- Open-gate clearance scans use actual contact triangles. Approximate
  visibility from one side of a gate, a socket pair, or a projected pavement
  match must never be reported as a full game traversal.

## Fine silhouette pass

Material resolution and mesh detail are independent. Select **Near**
and **High** or **Ultra** geometry in Models to examine:

- [Pavilion linings](vaults.ts). Each of the two eight-sided rotundas has
  alternating wide axial and narrow diagonal openings. Elliptical soffits
  spring from the upper masonry with separate bevels and two visible returns.
  The original step-cut supports, doorway clearance and pier positions stay
  fixed at all levels. The standalone soffit uses local dimensions in metres.
- [Bronze sculpture](statuary.ts). The guard material groups in the reference
  mark nine ornamental stations. The robe, folded sleeves and cowl are new
  fluted profile sweeps with analytic station tangents, not extracted statues.
  The two flanks of a bridge look towards one another.
- The [dome](landmarks.ts), lamps, marble columns, [weirs](dressing.ts)
  and clipped greenery. Curvature controls the silhouette, the stock response
  still depends on the live lighting and chosen material quality. A separate
  collision sampling count applies to the column and fountain supports.

For numerical comparisons, keep the scale and near/far choice fixed, and
pin the camera. Changing the sky phase, LOD and geometry budget together
obscures the source of silhouette changes.
