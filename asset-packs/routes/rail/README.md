# Railway · local trackwork

[Routes](../README.md) · [Metric route frames](../core/README.md) · [Builder rules](../../AGENTS.md) · [SDK](../../../packages/asset-sdk/README.md)

This module owns **static** track alignments and their local cross sections, not terrain, traffic, rolling stock, a timetable or a World publisher. Construction proceeds from the [public exports](index.ts) to [checked controls](parameters.ts), the [shared path sampler](../core/index.ts) and the [alignment planner](plan.ts). No preset name, renderer, world state or train implementation participates. A successful plan alone is not evidence that any physical surface exists.

## Parameters and placement

The authoritative **full parameter reference** is [railDomains](parameters.ts): each row lists inclusive minimum, maximum, editor increment, default, human-readable label including physical units, and inspector group. Packed colours are numeric sRGB8. Sparse edits use the same defaults and grid checks as complete preset values. The two categorical controls are connectivity (`layout`: line, turnout, crossover, diamond; default line) and bearer substance (`sleeper`: timber, concrete, steel; default timber). Examples are independently editable combinations, including light industrial tracks, a worn tramway, modern concrete bearers and illuminated steel on a slab. They do not constitute a style selector.

`railPorts({ length: 18, gauge: 0.97, rise: 0.63, bank: 2.1 }, { origin: [-8, 1, 3], heading: 36 })` returns outward frames at both ends. Axes are right-handed Y up; the origin is midway between the running heads. Heading zero follows +Z and positive angles turn toward +X. Use local metres (each origin coordinate within ±256), never a kilometre-scale GPU translation. Length is horizontal arc length; a grade is constant at easing 0, cubic with level landings at 1. A roofline-style crossfall is not used: bank rotates the section about the true spatial tangent.

- **Line:** independent curve, climb and cant. Level-crossing boards require a straight, level line with clear ends.
- **Turnout:** one curved branch tangent at the toe. The through distance and signed angle set the radius by `R = length / sin(angle)`, so the projected exit reaches the through end station. Only the branch exit is external.
- **Crossover:** a signed centre spacing defines a second through road and a pair of opposing circular half-sweeps. Their shared tangent follows a rotation twice the angle of the full chord. Both leads are internal; there are four external interfaces.
- **Diamond:** a second through road rotates about the midpoint. The four exterior ends must clear the other bed.

Junctions need straight, level approach planes. Place curved and graded runs **between** these modules. Short turns which invert the inner shoulder, overlap sleepers or crowd the landing, pitches below tie width, unsupported grades and incompatible combinations are explicit refusals, never silent repairs. This bounded section planner does not check vehicle kinematics or the full corridor outside the local module.

Use `railSection` for the total base width and the positive depth from tread to footing. A rail port matches width, gauge (inside faces), head width, rail height, sleeper exposure, bed depth and batter. A deck port at the same station is lowered by that total depth along the section normal. Its width is measured across the toes. Supply ends in one frame to `checkJoin` from the common route core; it checks pose, physical edge positions and profile. Never treat the support port as a running connection.

## Evidence

Run `npm exec vitest run tests/unit/assets/routes-rail.test.ts` for the [independent checks](../../../tests/unit/assets/routes-rail.test.ts). Invariant: changing finish or handedness must not break geometry; a same-width substitution with changed gauge must fail. The non-preset 970 mm elevated canted line and mirrored, rotated crossover exercise the same path and profile contracts. No global generator branch is needed to add another editable bundle. Neither an accepted socket nor a local test certifies traversal or a mobile performance target.

## Build and inspect

Open **Models → Routes → Railway track & junctions**, choose an example, edit its controls and press **Regenerate**. Or run `npm run dev` and open [the rail workbench](http://localhost:5173/models.html?model=routes%2Frail). The stateless [RailBuilder](index.ts) is a heavy Gallery operation. It passes a complete checked assignment to the same [buildRail](assembly.ts) that accepts sparse API input. The requested representation alone is created; the caller owns the returned buffers. An optional third argument, `AbortSignal`, fences allocation, run boundaries and asynchronous recipe hashing.

![Turnout, crossover, braced viaduct, skew diamond, at-grade boarding and guided slab](trackwork.jpg)

Actual local Gallery, Chromium/SwiftShader with **Day**, grid off, perspective camera, default preset seeds. The pairs above are Pier siding / Transfer road, Gorge crossing / Diamond crossing, Timber crossing / Orbital guideway. Below: River valley at detail 0, 1 and 2; Colliery cutting, Disused tramway and Express formation at detail 0. Reproduce with **Save PNG** at a 1336 × 920 viewport, then centre-crop the margin for a contact sheet. The four orthographic side views of River valley were also inspected. These images show isolated constructions, not populated routes or dynamic switching.

![LOD comparison and additional materials](detail.jpg)

```ts
import { buildRail, verifyRailJoin } from "@scenurgy/routes-pack/rail";

const branch = await buildRail({ layout: "turnout", length: 22, angle: -31, gauge: 1.067 });
const exit = branch.ports.find((port) => port.id === "branch.end");
if (!exit) throw Error("No branch landing");
const curve = await buildRail(
  { gauge: 1.067, length: 9, bend: 11, sleeper: "steel", lod: 2 },
  { origin: exit.center, heading: -31 },
);
const { maxError } = verifyRailJoin(branch, "branch.end", curve, "main.start");
```

### Construction and boundaries

- [Variable-width bands](fabrication.ts) stack the running head, web and foot on a trapezoidal formation. Through tracks own uninterrupted stock. Secondary surfaces are split by half-planes on both sides of the stock, including the tapered base, rather than offset by an arbitrary height bias. Each crossing reserves the specified flangeway on either side. The clips describe static surfaces, not moving point blades, wheel clearance or a watertight Boolean manifold.
- [Sleepers and details](surfaces.ts) use whole bays and a half-bay setback. Addressed seed channels control end loss, tone, individual retained bolts and clamps, shoulder grit and tufts. `pitch` is nominal; a fractional count is fitted to the run. `wear` changes the polished tread separately from web corrosion. `lighting` enables periodic marker lenses, not real lights. A positive `infill` adds planks between and outside heads, recessed 7 mm. Their outer ends do not constitute a verified roadway or pedestrian connection. To connect a real carriageway, sidewalks or a footpath instead, use the independent [level-crossing adapter](crossing/README.md).
- `trestle > 0` places the foot datum this distance below the start of a line. [Shared bridge structure](../bridges/README.md) consumes exactly the same stations, bed width and depth; no separate path fit or hidden duplicate upper deck. Pier count, width, truss height / bay, girder depth and frame colour are independent. Unsupported seats, insufficient spacing, bridge junctions and combinations outside the [bridge contract](../bridges/index.ts) are rejected. The base outside a trestle needs external support. No load rating, occupancy or terrain evidence is implied.
- [RouteSkin](../core/skin.ts) combines opaque finishes with range-to-part and slot identities, explicit substances, a static contact soup and no fracture. Each sleeper, retained fitting, rail component, board and marker has an address; stone and plant clusters are patch-level. The conservative physical rail is a full-height strip at head width; visual foot flanges, bevels, weeds, loose aggregate and hardware are not extra colliders. Keep contacts independent of picks. Smooth grade transitions and cant are analytical at stations; between stations the surfaces are chordal approximations, not simulation-quality track.
- [Edge verification](witness.ts) independently searches the actual indexed tread and underside triangles and collision stream. A cap sharing the right vertices without an adjacent running face is insufficient. `verifyRailJoin` checks both rail and support sockets and budgets nominal separation plus both measured errors against 0.1 mm. Tests tamper with just the treads and just the bed, preserving the declared contract. The local checks cover seams, not self-intersection, track access, event replay, vehicle motion or cross-chunk publication.

### Resource measurements

Near includes I sections, bevels and small fittings. Mid uses a web taper and drops loose stone and fasteners. Far keeps the running strips, sleeper tops, formation and structural silhouette. No missing low-detail ornament receives a pick. Geometry stays linear in station and bay count for these bounded junctions. Each clip budget is bounded by at most two through alignments. The [shared writer](../core/skin.ts) refuses over-budget contacts, triangles, bytes or ranges rather than changing an explicit design.

| Local preset   | Triangles near / mid / far | Geometry bytes near / mid / far | Static contact triangles |
| -------------- | -------------------------- | ------------------------------- | ------------------------ |
| River valley   | 7,532 / 662 / 300          | 587,496 / 51,636 / 23,400       | 540                      |
| Transfer road  | 29,905 / 2,571 / 1,103     | 2,332,590 / 200,538 / 86,034    | 2,199                    |
| Gorge crossing | 12,498 / 2,674 / 1,874     | 974,844 / 208,572 / 146,172     | 2,090                    |

Across 11 examples × 3 representations the measured static contact digest and attachment frames were unchanged within each example, and actual geometry bytes and triangles decreased. Geometry bytes include indices, positions and normals only. The largest example here used 1,125 parts; the maximum measured number of draws was 13. These are CPU-side observations, **not** phone GPU, frame-rate or total heap results. Additional tests cover independent top-down picks through repeated slots, clearance at a perpendicular crossing, cancellation, a reversed branch and dissimilar materials across a real joint.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Railway track & junctions · River valley**

![Railway track & junctions, River valley, rendered in the asset inspector](../previews/hd/rail.jpg)
