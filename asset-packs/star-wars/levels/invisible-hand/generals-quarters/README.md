# Invisible Hand · General’s Quarters

[Ship interiors](../README.md) · [Observation deck](../kit/README.md) · [Fittings](../../../props/invisible-hand/README.md) · [Connected observation route](../observation-route/README.md)

![View from the upper gallery toward the observation seat and bow glazing](forward.jpg)

Open **Models → Star Wars → Levels → Invisible Hand · General’s Quarters** (`/models.html?model=star-wars%2Finvisible-hand-generals-quarters`). The reference preset peels the roof and starboard glazing for inspection; **Observation watch** shows the room intact, opens a native Levels approach behind it and adds a camera-relative starfield. **Long gallery** changes the width, curvature, bay count, furniture and passage section. **Reduced station** leaves the mounting sites available without posts or furniture.

The four supplied reference views informed the swept windows, two service islands, recessed instrument table, upper walk board, red lamp standards and observation seat. For story context see Lucasfilm’s [Episode III story gallery](https://www.starwars.com/films/star-wars-episode-3-revenge-of-the-sith-story-gallery) and [Databank](https://www.starwars.com/databank/obi-wan-kenobi). This is the observation room, **not the command bridge**. Geometry and dimensions are authored estimates in metres, not a film scan or a claim of exact deck plans. The separate exterior ship is not edited. The room is static; lamps are optical finishes, not live scene lights. No actors, hazards or combat logic.

![View back toward the fitted passage, stairs, gallery and service wall](admiral.jpg)

## Babylon HD inspection

![Observation watch from the upper threshold](../../review/hand-generals-quarters.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Authoring and connection

```ts
import {
  buildGeneralsQuarters,
  buildQuartersComponent,
  planGeneralsQuarters,
  verifyGeneralsQuarters,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/generals-quarters";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";

const edits = {
  portalX: -1.25,
  portalWidth: 4.6,
  profile: "chamfer",
  upperHeight: 2.75,
  bays: 9,
  deck_stairCount: 16,
} as const;
const { socket, port, run } = planGeneralsQuarters(edits);
matchPassageEndpoint(socket, run);
const room = await buildGeneralsQuarters(0, edits, {
  leftConsole: false,
  table: { panels: 4, rightSeat: false },
});
const audit = await verifyGeneralsQuarters(room);
const strut = await buildQuartersComponent("support-strut", 1, { postHeight: 8.5 });
```

- The [planner](plan.ts) uses right-handed coordinates in metres: +Y up, +Z toward the bow, X across the deck. The floor beneath the circular platform is Y=0. The default **levels:Passage v1** centre is approximately `[0, 2.6, -14]`, outward bearing −π/2 from +X, clear size 4.2 × 3.8 m and chamfer profile. The default 7 bow chords and 3 plates per side yield 13 sealed panes. A single aperture through both the aft wall and the solid mesh opens onto a real landing.
- `plan.socket` gives the native Levels shape; `plan.port` gives the corresponding SDK attachment. Without an approach, stitch directly to that mouth. With `approach: true`, the included Levels sweep occupies it: continue at its far end rather than connecting another run over it. Misaligned, undersized or differently shaped mouths need a real adapter. The side hatches are **closed** and the pressure glass is solid despite transmitting light.
- `new GeneralsQuartersBuilder()` is a stateless Models adapter. Each call constructs one independent LOD using a job-local [Shell](stock.ts) and the deck, fittings and optional passage providers. No mutable geometry is cached between calls. For authored assemblies `buildGeneralsQuarters` defaults to an uncut room with no approach. `complete` is the full semantic geometry, `construction` its SDK declaration, `contact` the room-space collision soup, and `meshes` the inspection subset. The sky is a Models-only layer, not a room part, hit target or collider.
- Each [observation bay](observation-bay/README.md) mates at four profile landmarks. [Bulkhead](bulkhead/README.md) shoulder wedges close the two ends. The [struts](strut/README.md) and six optional fittings use actual deck frames. `mounts` contains all eight seats, `joints` only installed pairs, including the two strut heads. `verifyQuartersMount` compares position, full orientation, contract and version. The position of each installed foot is checked against real deck triangles before any object contact enters the room. A too-wide table can be valid in isolation yet fail in this recess. This is a bearing check, not a general clearance solver.
- The component cards run the same assembly functions in isolation. For lower-level use, supply a fresh shell to `appendObservationBay`, `appendMullion`, `appendAftBulkhead`, `appendStrut` or `appendCeiling`. Generate only one mullion per shared station. Poses, landmarks and units stay in the authored coordinate frame, not a normalized thumbnail box.

![Unfurnished compact variant with new bay count, aperture and overhead lighting](sparse.jpg)

## Parameters

The canonical [channel table](controls.ts) records the 99 room fields, ranges, increments, defaults and names. The prefixed deck controls are projected from the [native deck table](../kit/layout.ts). Presets set independent values, never a style branch.

| Channels                                                                                                                | Physical or visual meaning                                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `halfWidth`, `aft`, `shoulder`, `bowRadius`, `bays`, `sideBays`                                                         | Half-beam, signed aft plane, bow spring, fore depth, odd forward chord count and side divisions. The floor, ribs and roof share this perimeter.                                                                               |
| `height`, `upperHeight`                                                                                                 | Roof datum and walking height above the main floor. The upper landing and the finished native socket change together.                                                                                                         |
| `portalX`, `portalWidth`, `portalHeight`, `profile`, `surround`                                                         | Offset, clear dimensions, native contour and reveal width. The supporting wall is partitioned around that exact contour.                                                                                                      |
| `approach`, `corridorLength`, `bend`, `endProfile`, `outerWidth`                                                        | Add a real Levels run; length in metres, signed turn in degrees and far-end adapter.                                                                                                                                          |
| `sideHatches`, `conduits`, `hatchLights`                                                                                | Closed flanking covers, utility tubes on each side and overhead indicators.                                                                                                                                                   |
| `sill`, `rake`, `cowl`, `stile`, `reveal`, `railLights`, `cassettes`, `glass`                                           | Glass foot height, outward displacement at the widest point, upper fascia height, bar width, gasket depth, lamps, plate count and optical opacity.                                                                            |
| `strutRadius`, `socketRadius`, `socketHeight`, `flutes`                                                                 | Shaft and end radii, collar height and insert count. Room posts meet the real ceiling; only a standalone post uses `postHeight`.                                                                                              |
| `rackWidth`, `rackSpacing`, `panels`, `slats`, `spotCount`, `ceilingRibs`, `roofLights`                                 | Width and lateral offset of each lamp rack, banks per run, diffuser count, paired spots, plate courses and central amber cans.                                                                                                |
| `chair`, `table`, `beacons`, `wingConsoles`, `struts`                                                                   | Place children on deck sockets. Third-argument keys `table`, `chair`, `leftLight`, `rightLight`, `leftConsole`, `rightConsole` take per-child controls or `false`.                                                            |
| `bulkColor`, `rimColor`, `plateColor`, `bevelColor`, `metalColor`, `glassColor`, `lampColor`, `slotColor`, `emberColor` | Packed sRGB colours for rear wall, dark frame, crown, bright edge, brass, glazing, warm strips, overhead slots and amber indicators.                                                                                          |
| `roughness`, `wear`, `glow`, `bounce`, `shading`                                                                        | Plate finish, weathering, shell lens emission, metal reflectance and deck abrasion strength. With wear enabled, near and mid share one 256² or 128² grain map per build. Far omits the map.                                   |
| `seed`, `cutaway`, `stars`, `starCount`, `lod`                                                                          | Detail seed, inspection cut, space preview and star count, then near/mid/far representation. Positional LOD takes precedence in the programmatic API.                                                                         |
| `deck_*`                                                                                                                | The independent [deck](../kit/README.md) parameters under a collision-free prefix, including `deck_deckPitch`, `deck_padOffset`, `deck_daisHub`, `deck_walkSlots`, `deck_guardPitch`, `deck_plateTint` and `deck_upperDepth`. |

## Geometry, queries and costs

The [writer](stock.ts) groups by finish and inspection layer, retaining part and slot ownership per indexed range. The slot joins semantic owner, substrate, appearance and optical response. Decorative louvers, control buttons and lens rims are optically queryable, not invisible physics obstacles. The [resident output](resident.ts) contains exact structural surfaces with conservative static post and prop proxies. Contact bytes are hashed independently of visual LOD. Committed World state, NPC perception, moving joints and mobile frame times are outside this isolated proof.

![Inspection cut with both flights, two stations, tiered platform and real wall aperture](house.jpg)

| Default intact room, no approach            |         LOD 0 |         LOD 1 |         LOD 2 |
| ------------------------------------------- | ------------: | ------------: | ------------: |
| Triangles                                   |        54,544 |        30,530 |        13,379 |
| Vertices                                    |       120,198 |        68,906 |        29,527 |
| Resident visual bytes including shared maps |     3,697,440 |     2,086,572 |       788,922 |
| Draws                                       |            94 |            92 |            72 |
| Parts / slots                               | 2,981 / 3,026 | 2,284 / 2,304 | 1,628 / 1,624 |
| Contact triangles                           |         5,990 |         5,990 |         5,990 |

Each LOD retains all 55 attachment frames. Mid detail reduces insert, lamp and facet subdivisions; far merges light rows and omits small collars, grilles and deck seams. Guards are 315,000 visual triangles, 32 MiB of visual streams and 65,536 combined parts, slots, attachments and supports. The dense non-preset trial with 21 panes and a 22 m curved approach measured 92,922 triangles and 6,349,740 visual bytes at LOD 0. Counts exclude JavaScript objects and driver-specific allocations.

Run `npx vitest run tests/integration/assets/generals-quarters.test.ts` from the repository root. The [tests](../../../../../tests/integration/assets/generals-quarters.test.ts) recompute actual SDK geometry budgets, sample both sides of the physical and visual sill for every native shape, check rake seams and support failures, and admit every isolated preset at each LOD. Native Gallery renders used Chromium WebGL2/SwiftShader, 1440 × 810, studio illumination 1.0. To repeat the front view, use **Observation watch**, eye `[0, 4.95, -12.17]`, target `[0, 3.61, 10.89]`, vertical field 0.898 rad. The reverse view uses `[-7.8, 3.25, 9.7]` toward `[2.6, 4.07, -9.64]` at 0.972 rad. The compact view adds the display-only starfield to **Reduced station**. No film textures or backdrop photographs are required.

The wing stations accept the independent [walk-in console](../../../props/invisible-hand/walk-in-console/README.md). Its panels leave a real opening on the aft side; the deck kit fills the raised station approach with optional walkable treads without putting a collider through the operator space.

![Mounted horseshoe console with a physically open approach and no central drum](console-entry.jpg)

## Port/starboard transfer galleries

The two `quarters.catwalk` assemblies start at the stair datum in the same `Y = upperHeight` plane
as the original aft landing. Their inner and outer edges are reserved before the landing fascia is
built. They run only along the straight side panes, terminating before the panoramic bow. Their
0.155 m steel plate and narrow sill-mounted cantilevers leave a lower aisle; neither walkway takes
support from the glazing. Slim rails guard both exposed edges and the forward end. Segmented warm
lenses are separate, non-solid surfaces. The pressure hull and ship installation stay unchanged.

This room requests the `openTreads` variant of the shared transfer writer. A pair of continuous
gunmetal stringers supports each thin tread and small saddle. The center lens is emissive only.
The render hull has a real open riser gap; an invisible short contact riser matches each step
for consistent character travel. The lower floor continues under the flight. Legacy shared
Observation Deck and transfer component configurations keep their previous construction.
Near adds optical fastener shoes; the whole deck still has three geometric LODs, with exact
walk, rail, load and lamp locations across them. See `dooku-catwalk.test.ts` for direct optical and
contact probes at both stair flights, both gallery joins, and the unchanged exterior.
