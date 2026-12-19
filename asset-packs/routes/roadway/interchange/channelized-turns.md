# Raised-channel right turns

This optional Roadway corner is different from the annular roundabout and from a painted triangle.
The T or four-arm hub keeps its ordinary cross-traffic paving. One curved outer curb and a
solid raised separator form an independent minor-to-major right-turn passage. No original
through lane or pedestrian socket is severed to create the corner.

A Roadway graph can request the stock with `rightTurn: [incomingEdge, outgoingEdge]` on a
hub. It needs actual level, unsplit, two-way lanes, two walk banks, a shallow enough direction
change and room for both the island and a measured 3.55 m passage. Use `offerChannelizedTurn`
before committing a proposed placement. The renderer cuts out exactly the asphalt beneath
the island and emits native surface roles and contacts; the same construction applies to all
three geometry LODs, independently of materials.

The Russian city generator uses this only on a fitted public junction with an existing
four- or six-lane through avenue and a two-lane feeder. It checks land and existing route
leases, winter/relief constraints and authored features before trimming any connecting street.
The stock does not change traffic AI, right of way, or signal phases; those are not simulated
by this native geometry. Unfit roads stay ordinary.

## Validation

Windows World Worker witnesses: seed 149, signed owner (-1, 0), Near/Mid/Far;
seed 121, owner (0, 1), Far. Per witness: 2,424 receiving road tyre probes,
216 connected footway probes and 505 swept turn probes. Four island cap faces
have raised contact without any underlying asphalt surface. Seed 149's full
Far owner packet (7,912,014 bytes) requests the neighbouring receiving owner
normally. A fixed authored paving point inside the candidate lease retains
its identity and vetoes the optional corner without losing any of the four
original road exits. The 80°, 85°, 90° Roadway fixtures retain their measured
contacts at each LOD. No mobile FPS or traffic simulation claims.

## Corner and land refinement

The other corners reuse their ordinary, tighter curb returns while the selected
corner alone carries a wider turning radius. Dashed visual guidance follows the
certified curve and ends before the original pedestrian zebra and merging tails.
An explicit zero mark width suppresses that guide; it does not change collisions.
The public pavement reserve now follows the real native footprint in narrow,
conservative 1.65 m spans, rather than covering the hub's entire bounding disc.
Authored placements still veto the intervention conservatively before trims.

Windows verified on the mixed-use baseline `2332420`: native seed 149 Near/Far,
seed 121 Far and the authored retained paving point. The two unit cases and
strict checks of all seven changed code/test modules passed. The matched
1440×860 Babylon Far/HD frames, seed 149, were visually checked for the guide,
curved approaches and returned non-pavement space. The visible crop is not a
complete driving-world view.
