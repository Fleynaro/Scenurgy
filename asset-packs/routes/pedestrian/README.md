# Pedestrian corridor

[Routes](../README.md) · [Metric frames](../core/README.md) · [Verification](../../../tests/unit/assets/routes-pedestrian.test.ts)

[planPedestrian](alignment.ts) fits a tapered walking width to one horizontal
arc. Use it from `@scenurgy/routes-pack/pedestrian`. The [control table](controls.ts)
is the machine-readable reference: each row gives inclusive bounds, increment,
default, meaning with units and inspector group. Placement is separate:
`from` fills an omitted entry heading, origin and width from a `walk` port;
`to` fills an omitted exit width and verifies the resulting alignment. A conflict
throws rather than moving the neighbour. Use a sequence of spans to change turn
direction. No global route layout, site clearance or World writes happen here.

Coordinates are local metres, +Y up, +Z forward at heading zero, +X right.
Bend and heading are degrees. Width blends cubically and transverse relief
fades at both open sockets. Independent outer toe heights accept 2–129
equidistant survey samples per non-zero shoulder. Sampling is at the emitted
course boundaries, not a claim to fit a terrain mesh between those points.

`steps: 0` follows the shared ramp grade. For N risers, N−1 spaces separate
level end aprons. Every `flight` rises an intermediate landing replaces one
space. The remaining horizontal run is fitted to equal treads and checked on
the inside stringer, not the centreline. Use 4–28 cm risers in either direction,
zero crown, ruts, wander and relief for steps. The inside ramp grade guard
is 60%, not an accessibility guarantee. Keep spans within 500 local metres;
whole-turn, folded, off-grid and over-budget requests fail explicitly.
This layer only plans sections, not runtime activation.

Run `npx vitest run tests/unit/assets/routes-pedestrian.test.ts` for 120
translated and rotated ramps/flights, pitched and incompatible seams,
independent ground, numeric validation and resource refusals.

## Inspector and SDK

Start `npm run dev` and open `/models.html?model=routes%2Fpedestrian`.
An example just fills [editable values](examples.ts). No name, genre,
neighbour implementation or example number reaches the sweeper.

![Twelve in-engine views of generated paths](paths.jpg)

In Gallery order, left to right:

1. Mosaic ascent, Field track, Worn cobbles.
2. Terracotta walk, Station ramp, Tidal boardwalk.
3. Processional terrace, Signal descent, Woodland shortcut.
4. Plain sidewalk, Market steps, Overgrown causeway. The latter is a
   worn exposed earth bed, not an embedded vegetation provider.

These are cropped **Save PNG** outputs from a local Chromium/SwiftShader
Gallery run (1460 × 940 viewport, Grid off, Day, perspective, preset seeds).
[Babylon's inspector](../../../apps/client/gallery/rendering/README.md)
supplies lighting, shadow and background. Neither the floor plane nor
the drop shadow is a physical terrain surface.

```ts
import { buildPedestrian } from "@scenurgy/routes-pack/pedestrian";

const first = await buildPedestrian({
  width: 1.9,
  endWidth: 2.25,
  length: 11,
  rise: 0.52,
  bend: -33,
  block: 0.36,
  course: 0.19,
  bond: 0.5,
  leftCurb: 0,
});
const flight = await buildPedestrian(
  { steps: 12, flight: 6, rise: -2.16, length: 8, bend: 42, nose: 30 },
  { from: first.ports[1] },
);
```

[The builder](builder.ts) accepts a sparse object, optional placement and a
cancellation signal. Only the Gallery adapter requires complete records. The
result includes the plan, two outward `walk` ports, semantic construction,
resident SDK measurements, a separately SHA-256-pinned static contact resource
and actual indexed draw batches. The caller owns buffers. No moving character,
terrain mutation, installed physics body, handrail, destruction or load rating
is implied. Keep origins local. A level-ended unbanked sidewalk supplies a
compatible socket independent of deck appearance. Other angles, clearances and
incompatible grades need an appropriate transition; an adjacent shoulder or
curb is not part of the clear-width guarantee.

### Rolled sidewalk transitions

Set `bank` and `endBank` independently in 0.1° increments from −12° to 12°,
positive lifting travel-right. The same [route frame](../core/index.ts)
rotates the full section about the pitched tangent. A cubic sweep eases the
crossfall change. The returned `plan.path` is the centreline, not a constant-bank
approximation of this sweep; use the fitted `ports` and `plan.rows` for positions.
For example, on the **end** of a road banked +6°, pass `{ bank: 6, endBank: 0 }`
to return to level. At the road's **start**, reverse the bank sign because
travel is reversed. The optional `from` witness never silently overwrites
declared bank or grade. Lift the endpoint slope independently with matching
`rise / length` and `easing`. A flight needs two level endpoints: insert a
transition first, rather than tilting individual steps. The check rejects
folded planar projections and steep (>60%) rolled walking triangles after
Float32 packing. This verifies mating surfaces, not structural clearance
between neighbouring foundations. Older 54-field inspector files gain
two neutral crossfall values on import.

### Controls and interactions

The 54 numeric controls use the exact [domains and defaults](controls.ts).
The other two controls are `tiled` (true) and `stock` (stone, also earth,
ceramic, timber, concrete, metal or polymer). Angles are degrees, distances m
except the dimensions individually marked mm, colours packed sRGB8 integers.

| Controls                                                                        | Effect                                                                                                                                                                                       |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| length, bend, rise, easing, width, endWidth, wander, depth                      | Centre arc, independent signed turn and slope, grade easing (0 linear, 1 level ends), clear widths, asymmetric width noise and backing depth.                                                |
| steps, flight, landing, apron, minGoing, nose                                   | Riser count, maximum uninterrupted flight, intermediate and end runs, minimum inner chord, and upper band on the vertical face. The band cannot exceed a riser.                              |
| crown, rut, relief                                                              | Signed parabolic camber, twin quarter-point channels and irregular relief on the actual supporting bed.                                                                                      |
| leftCurb, rightCurb, curbHeight, leftShoulder, rightShoulder, leftTie, rightTie | Independent curb widths outside the passage, reveal and verge width. Relative toe heights apply unless a surveyed side overrides them.                                                       |
| course, block, bond, joint, chamfer, irregularity, lift                         | Longitudinal target pitch, transverse unit pitch, alternate-row offset, joint width, corner clipping, joint perturbation and bevel rise. Very short clipped units below 4 mm remain bedding. |
| missing, band, check                                                            | Fraction of missing blocks, interval in rows for accent courses (zero disables), probability of a contrasting alternate square.                                                              |
| guide, duty, glow                                                               | Inlaid fraction of existing curb width, illuminated fraction of course length, self-light for inserts and nosings. No independent scene lights.                                              |
| aggregate, grain, wear, scatter, roughness, metal                               | Loose stones per metre, radius limit, weathering, colour spread, roughness and metallic response. Geometry addresses rather than draw order drive random channels.                           |
| surface, accent, bed, rim, earth, stripe, gravel                                | Top finish, accent, joint/backing, edging, slope, guide and loose stone tints.                                                                                                               |
| seed, lod                                                                       | Reproducible integer variation, requested representation only.                                                                                                                               |

### Physical and optical boundaries

[Shell construction](shell.ts) sweeps deck, upright reveals, outer verges and
a continuous soffit through adjacent sections. Explicit vertical risers join
flat landings. Their visible nosings replace part of the riser, not extra
contact ledges. The solid mesh is Float32 triangle soup in CCW XYZ; vertical
walls mean this is **not** an upward-only SDK terrain contact file.

[Paving](paving.ts) fits running bonds between two varying widths. Each patch
is [clipped](surface.ts) against the exact support diagonals, then projected
by barycentric weights. Mortar and inlay have real openings, not overlapping
decals. Physical camber, depressions and the underlying load surface persist
even below missing tiles. Small optical bevels, gravel and soil grain do not
become physical steps. Seeds isolate colour variation from structural wear.

Finish batches own contiguous triangle ranges for units, gravel, landings,
treads, risers, nosings, individual interrupted inserts, left/right curbs,
earth and foundation. Each resolves through an opaque part slot; decorative
detail omitted at distance is not pickable. At LOD0 the units have bevels
and clipped corners. LOD1 keeps individually selectable flush units, row
joints and the larger pebbles. LOD2 merges courses onto the bare support,
retaining stairs, guides, width and structural breaks. A completely stripped
bed can already be minimal; the builder never pads it with duplicate facets.

![Same stair geometry at the three LODs, then side, entry and exit](flights.jpg)

First row: near / middle / far. Second row: Gallery left / back / front.
Inspected all four orthographic sides, top, each preset and the three matching
perspectives. A first-pass depth conflict at mid distance motivated the
partitioned joints and the independent projected-area test.

| Preset         | Triangles near / middle / far | Near CPU geometry bytes | Constant contact faces |
| -------------- | ----------------------------: | ----------------------: | ---------------------: |
| Mosaic ascent  |        10,226 / 2,436 / 1,240 |                 797,628 |                    752 |
| Field track    |           7,096 / 2,368 / 976 |                 553,488 |                    976 |
| Worn cobbles   |        21,702 / 4,846 / 1,644 |               1,692,756 |                  1,644 |
| Plain sidewalk |                302 / 134 / 78 |                  23,556 |                     78 |

Measured typed geometry only, not JS metadata, GPU memory or phone timing.
Work is proportional to course count plus clipped details; there are at most
eight transverse support intervals. Refuse over 512 courses or 2,400 planned
units plus pebbles, subject also to the [common writer](../core/skin.ts)
triangle, byte and range bounds. Split at an explicit socket to exceed a span.
The focused suite checks all 36 preset–LOD combinations, collision invariance,
ray hits on actual treads, unit vs mortar picks, projected area, cancellation
and direct/Gallery replay. A new compatible `walk` provider supplies the same
frame data without changing this builder; replacing it with a road-surface
port or shifting the datum by a centimetre is a hard failure.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Paths, promenades & stairs · Mosaic ascent**

![Paths, promenades & stairs, Mosaic ascent, rendered in the asset inspector](../previews/hd/pedestrian.jpg)
