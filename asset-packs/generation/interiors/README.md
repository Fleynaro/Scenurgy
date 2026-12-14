# Vector interior generation

[Generation pack](../README.md) · [Native Levels](../../levels/README.md) · [Furniture](../../furniture/README.md) · [Joinery](../../interior/README.md) · [Loose objects](../../indoor-props/README.md)

This worker-only module fits a bounded, independent indoor drawing. It does not install
old World services, solve semantic relations or link an outdoor cave to another map.

## What a drawing means

Use a version-1 interior map in [Vector World](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md).
Coordinates are metres in XZ. Positive yaw turns +Z towards +X. A room or exit point
fixes the room centre. An entry point fixes the _centre of a real threshold at floor
height_, yaw into the room; put it on a wall, or give it space to induce its own
vestibule. Room dimensions are the nominal envelope, not a promise of a rectangular
floor behind each corner: oblique connections cut an aligned jamb into the envelope.
A cave polygon requests rock lining and a level floor; it does not cut outdoor terrain.
Storey spacing is 4.5 m. Adjacent heights can connect with actual treads and risers.
An exit names the destination room, not a second exterior portal.

```json
{
  "version": 1,
  "seed": 7,
  "mode": "interior",
  "context": { "era": "modern", "gothic": 0.4, "cost": 0.64 },
  "features": [
    { "id": "a", "kind": "point", "role": "entry", "at": { "x": 24, "z": 22 } },
    { "id": "b", "kind": "point", "role": "exit", "at": { "x": 68, "z": 79 } },
    {
      "id": "c",
      "kind": "point",
      "role": "object",
      "at": { "x": 32, "z": 46 },
      "need": { "classId": "sofa", "context": { "royal": 0.9 } }
    }
  ]
}
```

An empty drawing grows a seeded connected graph. In a drawing without a pinned
threshold, a wide, unoccupied external edge is preferred whenever one is available.
Even a context polygon with a furniture quota alone can induce an appropriate
host room on its assigned storey; the boundary constrains its contents, not walls.
With detailed strokes, each segment
retains its centreline; bends, ends and same-floor intersections occupy landing cells
unless a room already houses a vertex. Different floors never join merely because
their projections cross. Connections reserve space, cut aligned openings at both
ends and roll back rejected alternatives. The shell adapter localizes every module
before calling Levels construction, keeping float vertex precision at distant origins.
Page requests emit only centre-owned instances and list dependencies for crossing
envelopes. This is one bounded indoor map, not infinite independent indoor regions.

## Furniture and fit

A point fixes the local asset placement pivot (by default the centre of its coarse
horizontal envelope at the measured base), not an arbitrary native mesh origin.
A region's required list is a quota, not an instruction to place every object at
its centroid. All stock, including automatically chosen objects, goes through the
[provider registry](../resolver/README.md). Alternative suppliers can advertise
the same class. For example chair and table each have different compatible native
providers. Pass providerId only when substitution would be wrong. Requested scalar
controls are exact; unsupported fields and impossible sizes are not silently dropped.

Room lining, furniture colours, construction details and wear project from mixed
context axes before low-level edits. A coarse native survey defines the placement
and a conservative trim allowance. The requested LOD is measured again. Rotated
footprints must clear walls, apertures, a connected circulation path and other
furniture. A pinned obstacle can trigger a bounded visibility detour. Tabletop
objects such as a kettle use a measured host with nine independently checked
horizontal contact rays. Hanging fixtures are not offered as floor props.
Slots for inferred loose items are optional; exact pins and quantities are not.

## Limits and verification

Simple convex rooms and concave outlines divisible into clear convex cells
are supported (3–32 usable outline vertices; redundant collinear points are fine).
The bounded partitioner searches up to 512 subrings along internal diagonals,
avoids hard pins and creates opposing native apertures at the same centre and
elevation on each shared edge. The two neighbouring cell occurrences expose
one another in `params.adjacent` rather than pretending to have a zero-length run.
Queries with a notch narrower than needed for a walkable cell, holes, impossible
jambs or no admissible split are rejected rather than filled.

Allow one opening per final wall edge, free cell spans 3–52 m,
height 2.7–4.35 m and portal width 1.8–10 m. A native run is 1.05–120 m with
at most 100 treads (rise ≤ 18 cm and run ≥ 28 cm); split longer authored strokes.
Limits: 512 m drawing span, 32 cells, 48 runs, 1,536 connection attempts, 80 loose
instances including supports, 64 candidate slots per fit, plus shared page limits.
The solver is bounded rather than complete: an unsupported polygon, failed
connection, obstruction or exceeded budget reports a diagnostic, not a successful
partial floor. Synthetic scenarios are never selected by file name or seed.

`tests/integration/vector-interiors.test.ts` probes emitted indexed buffers,
stairs, concave seams and notches, class selection, support, context, deterministic
ownership and refusals.
It does not certify character navigation, a portable save, or a mobile GPU.
