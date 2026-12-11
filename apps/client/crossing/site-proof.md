# Dry approaches and bridge bearing survey

[Crossing composition](README.md) · [Terrain and passive channel](../../../asset-packs/settlement/reference-surveys/terraced-reach.ts) · [Local triangle tools](../../../packages/generation/spatial/routes/README.md) · [Stage 1](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

The [crossing site](site.ts) composes an existing seed-varying terraced reach, two closed dry bearing footprints and two real level [paving solids](../../../asset-packs/settlement/infrastructure/level-pavement.ts). It neither interprets director words nor chooses, commits or activates the bridge. The street and bridge layers have independent render and contact ownership.

## Inputs, physical meaning and authority

For the current eastbound offer, the west street spans X 0.5–2 m and the east street 30–36 m, both centered at Z 32 m with a 3 m clear pavement. The resulting stone render and welded collision solids start on the observed terrain and end **125 mm above** it. Both pavement finishes and the requested deck port use that same elevation. West and east abutments occupy X 2–4 and 28–30 m respectively; the survey covers their entire **3.5 m** width, including shoulders outside the 3 m walking strip. These are finite edition parameters, not universal dimensions for roads, bridges or terrain.

This survey certifies stable _geometry_: level, gap-free, dry topographic contact over both full foundation footprints. The bridge recipe embeds its stone seats in the undisturbed terrain surface. No subsurface material, foundation capacity, excavation, structural safety or agent traversal is inferred. A later site with sloped embankments, earthworks, piers, a diagonal road, multipart channel, multiple tiles or unknown occupancy needs other specialized evidence. A refusal for this profile is not a global contradiction.

## From emitted triangles to ground elevation

1. Rebuild the authored terrain in its original frame and generate the passive reach using its existing constant-width grade/depth/bank checks. Independently read back the indexed water against exactly the same terrain seen by the site. Do not substitute a bounding box from a design or a parcel/cottage generator.
2. Verify the reach fits strictly between the opposing bearing rectangles and spans their _entire_ Z width. The wet footprint is closed; grazing either footing is not dry.
3. Validate the native tile edition/interior and read vertices from its final triangle indices in exact half-mm ticks. A level west face nominates a candidate elevation only. The union of correctly wound, coplanar triangles must cover **all** four closed rectangles, including the west tile-edge fan and contact seams. Duplicate area does not patch a hole.
4. On every triangle actually intersecting a rectangle, clip exactly in homogeneous integer coordinates and ensure _every_ resulting vertex is at that elevation. This also detects an extra sloping/elevated face over a valid flat base without rejecting a sloped neighboring cell that only meets the rectangle along a level edge.
5. Under the entire possible span, land may fall away but must not rise above the bearing datum. The channel is not filled to fabricate a road. Only then emit the stone paving and independently read back all six physical faces of both streams. Verifying deck ownership, the joint route, the water-to-timber clearance, atomic publication and native activation remain separate duties.

Work is linear in the bounded terrain index stream outside the exact [coplanar union](../../../packages/generation/spatial/routes/coverage.ts). Each of four constant-size support probes has a separate candidate ceiling. No global heightmap, world mutation or native handle is involved. Cancellation propagates as an abort; telemetry records one bounded summary for the operation plus existing terrain/hydrology child phases.

Run `npx vitest run tests/integration/crossing/crossing-site.test.ts tests/integration/settlement/level-pavement.test.ts`. The [independent site oracle](../../../tests/integration/crossing/crossing-site.test.ts) uses a different rectangle clipper on actual triangles, three seeds, deleted fan faces under the west lane and abutment, an overlaid face, a shoulder depression, a spur in the channel span, wet endpoint contact, cancellation and a failing exporter. [Pavement tests](../../../tests/integration/settlement/level-pavement.test.ts) additionally sever render and native-contact faces independently.
