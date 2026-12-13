# Death Star · pedestrian station kit

## HD inspection

### Side corridor

![Dark inset panels and a recessed side opening beside the end doors](../hd/death-star-station-corridor.jpg)

**Death Star · Side corridor** · LOD 0 · 4,014 triangles · 8 draw calls in this view.

### Stair flight

![Handrails lead up between perforated light panels](../hd/death-star-station-stair.jpg)

**Death Star · Stair flight** · LOD 0 · 2,708 triangles · 7 draw calls in this view.

### Service spine

![Opposing side doors and repeated wall light slots along the spine](../hd/death-star-station-spine.jpg)

**Death Star · Service spine** · LOD 0 · 5,284 triangles · 7 draw calls in this view.

### Briefing room

![Circular briefing console under a suspended light ring](../hd/death-star-station-briefing.jpg)

**Death Star · Briefing room** · LOD 0 · 7,464 triangles · 8 draw calls in this view.

### Operations room

![Raised operations platform with nested screens and a bank of indicators](../hd/death-star-station-operations.jpg)

**Death Star · Operations room** · LOD 0 · 4,678 triangles · 9 draw calls in this view.

### Instrument vestibule

![Instrument racks framed by two amber light grilles](../hd/death-star-station-instrument.jpg)

**Death Star · Instrument vestibule** · LOD 0 · 4,914 triangles · 8 draw calls in this view.

### Control room

![Glowing control table encircled by illuminated wall grilles](../hd/death-star-station-control.jpg)

**Death Star · Control room** · LOD 0 · 8,262 triangles · 9 draw calls in this view.

### Utility gallery

![Pipe banks above the maintenance aisle with flush floor grating](../hd/death-star-station-service.jpg)

**Death Star · Utility gallery** · LOD 0 · 8,028 triangles · 8 draw calls in this view.

### Central light well

![Guarded bridge between tall service columns in the central well](../hd/death-star-station-shaft.jpg)

**Death Star · Central light well** · LOD 0 · 18,410 triangles · 10 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

Nine editable builders share one shell vocabulary, one set of finish controls and one
Levels connector. The 23 Gallery assignments are **recipes**, not style switches.
A passage becomes an elbow, tee or cross by changing the available exits, not by
resizing a frozen mesh. The selected profile is deliberately rectangular: use a
Levels adapter to continue into a different cross-section.

![Warm corridor mated directly to the cool spine at the centre portal](views/pair.jpg)

The two runs above use their own materials but share one finish atlas. The
straight corridor's back socket sits on the next spine's front socket at
`[0, 0, 6]` after translating the 12 m spine by 12 m in +Z. The opening ahead
on the left of the image is its east turn, left free for the next module.

## Visual reference and vocabulary

The director's [station studies](https://github.com/Fleynaro/WorldGen/tree/cecbd45d251f5fdaf340710ebfc69de14f9457d8/model_references/star_wars/mb2_deathstar)
specify the motifs, not measured dimensions. The source set is **mb2_deathstar**,
not the separate CTF map. The [Star Wars Databank](https://www.starwars.com/databank/death-star)
identifies the station. [Movie Battles II 1.8 release notes](https://community.moviebattles.org/threads/moviebattles-ii-version-1-8-released.8713/)
use “side corridor” and “control room” terminology. Other room headings below
describe the visible function; they are not claims about canon deck names.
All surfaces are built from parametric geometry and neutral procedural materials.
No map files, shipped meshes, fonts, captures or game textures are sampled for rendering.

These are actual Chromium/Babylon.js captures. In an intact isolated module the dark
opening leads to the empty inspection stage, **not** a filled wall. The second
column shows alternate assignments with the roof and two camera-facing sides
removed for inspection. Contact and authored optical geometry stay intact.

| Reference / builder and principal features                                                                                | Eye-level study                                  | Different assignment, inspection cut                         |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------ |
| коридор 1 (2) · `corridor` · warm slotted emitters, bevelled hatch returns; right elbow / four-way landing                | ![Right-angle side passage](views/corridor.jpg)  | ![Four-way landing](views/alt-corridor.jpg)                  |
| коридор 2 (1) · `stair` · guardrails and raised upper threshold; main deck / tall flight                                  | ![White-lit flight](views/stair.jpg)             | ![7.2 m rise](views/alt-stair.jpg)                           |
| коридор 3 (1) · `spine` · rounded piers, cold light; capped landing / port turn                                           | ![Capped service landing](views/spine.jpg)       | ![Branch to the west](views/alt-spine.jpg)                   |
| комната 1 (2) · `briefing` · annular working surface, keys, suspended hoop; table bay / side galleries                    | ![Briefing table](views/briefing.jpg)            | ![Four entries outside the table](views/alt-briefing.jpg)    |
| комната 2 (2) · `operations` · low two-step platform, splayed displays and status wall; raised console / shift change     | ![Operations dais](views/operations.jpg)         | ![Six screen bays and cross aisle](views/alt-operations.jpg) |
| комната 3 (1) · `instrument` · opposing banks under diagonal hoods; opposing panels / small relay                         | ![Framed instrument board](views/instrument.jpg) | ![Single screen per alcove](views/alt-instrument.jpg)        |
| комната 4 (4) · `control` · projection table, dark viewport, static cylindrical lift; control station / parallel readouts | ![Control room](views/control.jpg)               | ![Wide three-way control room](views/alt-control.jpg)        |
| комната 5 (1) · `service` · guarded risers, overhead pipe runs and grating; distribution bay / maintenance cross          | ![Service channel](views/service.jpg)            | ![Five lines per bank](views/alt-service.jpg)                |
| зал 1 (4) · `shaft` · guarded crossing with a glazed floor; channel crossing / high service tower                         | ![Central well](views/shaft.jpg)                 | ![Taller inspection well](views/alt-shaft.jpg)               |

The remaining **ангар** (4) and **коридор с лазером** (3) studies are addressed by the
separate bay, overlook and light-gallery modules. The cross-section below shows the
actual independent [light insert](../channel/index.ts) at the lower two seats. This
is a static, decorative surface. Its centreline never becomes a walkable doorway.

| Through the crossing                               | Control desk                                   | Inset view plate                      |
| -------------------------------------------------- | ---------------------------------------------- | ------------------------------------- |
| ![Light seen through the glass](views/channel.jpg) | ![Radial projection desk](views/holotable.jpg) | ![Glazed star plate](views/scope.jpg) |

## Build and mate

```ts
import {
  buildStationModule,
  planStationModule,
  stationFinish,
  verifyStation,
} from "@scenurgy/star-wars-pack/levels/death-star/station";

const elbow = planStationModule("corridor", { forward: false, right: true });
const finish = stationFinish(0);
const room = await buildStationModule("control", 0, { left: true, radius: 1.7 }, finish);
await verifyStation(room);
// elbow.ports and room.plan.ports are ordinary Levels sockets.
// Translate one sill to the other after rotating their outward bearings to oppose.
// Append room.complete in physical assemblies; room.meshes may be the inspection cut.
```

- Local origin: centre of the lower finished deck, +Y up, metres. The front
  threshold faces −Z. `forward` adds +Z, `left` adds −X, `right` adds +X.
  Yaw starts at +X and increases towards +Z. Each 4.2 × 3.8 m `square` opening
  publishes a `levels:Passage` attachment; the connection tolerance is 0.1 mm.
- The stair has front and back only. There is a 0.75 m landing at each end.
  The upper sill is exactly `rise` above the lower one. Step count is
  `ceil(rise / 0.18)`; the available run per tread must be at least 0.28 m.
  Otherwise planning refuses the assignment. Branch from a flat landing.
- The central well has **west/east only** at Y = 0. A 6.2 m bridge covers only a
  narrow strip of the open well. Its middle 5.4 m is glazed, load-bearing and
  optically transmissive. The sump is at −16 m. With `channel` on, two 6 × 6 m
  openings are centred at `[±width/2, −10, 0]`. Their required
  `star-wars:station.beam` attachment normals face outwards. Without this
  switch, the main walls continue across both openings. A production parent
  supplies the insert and continuations, never a second coincident floor.
- The projection table, console banks, static lift and viewport are furniture
  built into the rooms. The viewport has a real transparent pane but **no**
  external passage. Hatches, lifts, marks and readouts are not animations,
  gameplay devices or simulations.

## Controls

[plan.ts](plan.ts) defines the precise numeric domains, slider increments and
defaults; [gallery.ts](gallery.ts) contains every editable assignment. Metric
spans can also be supplied directly at higher precision for exact final seams.

| Controls                                | Effect and supported domain                                                                                                                                                              |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `width`, `depth`, `height`              | Envelope X, Z and vertical headroom. Passage minima 6 × 6 m, furnished rooms 16 × 16 m, well 28 × 28 m; maximum 36 × 36 m. Height 4.5–9 m or 26–44 m for the well.                       |
| `rise`                                  | Stair-only deck difference 0.5–9 m, subject to the tread constraint above.                                                                                                               |
| `forward`, `left`, `right`, `shutters`  | Individual rear and lateral apertures; unused walls get solid closed leaves instead of continuous paneling when shutters are enabled. Fixed flight and well topology omit these toggles. |
| `channel`                               | Expose the lower optical ports of the well; cannot be enabled on a passage.                                                                                                              |
| `pitch`, `reveal`, `slats`              | Nominal 1.5–4 m panel division, 0.04–0.32 m frame relief, 1–6 blades in unlit near-detail vents. Panel ends divide the actual span, never accumulate rounding.                           |
| `lamps`, `cells`, `warmth`, `intensity` | 0–5 regular light stations per span, 2–8 main lens rows, amber fraction 0–1, emission multiplier 0–3. Frame markers are independent; use zero intensity to extinguish them too.          |
| `pipes`, `consoles`, `radius`           | 1–5 conduits per chase on control/service builds; 1–6 readouts per console bank or radial groups per quadrant; 1.4–2.3 m table radius where present.                                     |
| `steel`, `enamel`, `deck`, `accent`     | Packed sRGB RGB24 pigments for machined alloy, wall enamel, walking surfaces and indicators.                                                                                             |
| `wear`, `polish`, `seed`                | Unit weathering and polish, plus an integer 0–65535 for deterministic strip and readout variation.                                                                                       |
| `lod`, `cutaway`                        | 0 close / 1 middle / 2 far, and optional display-only masking. The explicit build argument selects detail.                                                                               |

## Geometry, identities and cost

[lining.ts](lining.ts) defines a local workplane for repeated panels, thresholds
and slotted lamps. [fittings.ts](fittings.ts) uses the same plane for radial,
splayed and axial equipment. [vertical.ts](vertical.ts) constructs the stair and
well from the same resolved spatial contract. [writer.ts](writer.ts) counts
geometry first, then allocates once per finish. Surface ranges still identify a
part, coating, substance and optical response. For example,
`station.podium.monitor.0.readout` and `station.podium.monitor.2.readout` are
different screens under different display parents, even in the same draw.

The [shared finish](../shared/finish.ts) is a neutral sheet of pigment, grain and
panel lines. **No baked light, highlight, shadow, scene colour or light spill.**
Bare alloy and dielectric paint use different PBR values. Luminous emitters are
separate material ranges; emission alone is not a room light. One build job
shares one 512² RGBA tile at LOD0 or 256² at LOD1 across mapped draws, with
separate UVs. LOD2 has no image or UV cost. Do not reuse a transferred job's
detached buffers. Near cells are bevelled, middle ones rectangular, distant ones
collapse to bars. Physical contacts and ports are unchanged.

Measured on intact default modules, except the well has open optical seats.
Numbers are near / middle / far. Bytes include positions, normals, indices,
UVs and each atlas once; **not** contact arrays, JS metadata, additional GPU copies,
mipmaps or the draw cost of the rest of the level.

| Module      |              Triangles | Material draws |                    Mesh bytes | Contact faces |
| ----------- | ---------------------: | -------------: | ----------------------------: | ------------: |
| Corridor    |    4,014 / 1,652 / 476 |      8 / 8 / 8 |  1,276,756 / 359,544 / 25,704 |            32 |
| Stairs      |    2,708 / 1,240 / 378 |      7 / 7 / 7 |  1,206,264 / 339,536 / 20,892 |           142 |
| Spine       |    3,974 / 1,580 / 464 |      7 / 7 / 7 |  1,293,860 / 361,352 / 27,360 |           212 |
| Briefing    |  6,378 / 3,924 / 1,312 |      8 / 8 / 8 |  1,442,460 / 515,864 / 75,264 |           296 |
| Operations  |    4,678 / 2,136 / 668 |      9 / 9 / 9 |  1,326,628 / 394,672 / 36,648 |           104 |
| Instruments |    4,914 / 2,180 / 640 |      9 / 9 / 9 |  1,339,372 / 397,144 / 35,712 |            92 |
| Control     |  7,176 / 4,812 / 1,636 |   10 / 10 / 10 |  1,510,096 / 588,360 / 96,216 |           376 |
| Service     |    6,942 / 4,768 / 906 |      8 / 8 / 8 |  1,529,140 / 618,176 / 48,924 |           500 |
| Well        | 18,518 / 7,750 / 2,462 |   10 / 10 / 10 | 2,170,276 / 754,756 / 142,932 |           738 |

For context, the near well has 2,892 semantic parts; compact JSON serialization of its
construction is 1,270,880 bytes, not a JS heap estimate. A separate crowded 36 × 36 ×
44 m near well with minimum pitch, eight cells, five banks and one lamp colour was
SDK-checked at 32,290 triangles, 10 draws, 2,932,652 mesh bytes. Subdividing each
vertical chase at most ten times prevents overrunning a single 16-bit lamp batch.
These are geometry measurements, not a frame-rate or mobile acceptance result.

## Reproduction

Run `npx vitest run tests/unit/death-star-station.test.ts --minWorkers=1 --maxWorkers=1`
from the repository root. The focused matrix validates the uncut SDK data, checks
surface ownership, exercises bounds and probes the actual contacts and rendered
triangles through the centre, threshold edges and well openings.

To inspect the corresponding modules, run `npm run dev`, open the asset browser
and select **Star Wars → Levels → Death Star**. Pick the named preset, set detail
0, and turn off inspection masking for interior views. The examples use the app's
Babylon Gallery viewer, 1056 × 594, studio intensity 1.3, grid and external floor
receiver hidden. The pair looks from (−1.12, 1.7, 0) to (0.06, 2.08, 8.9).
The optical-seat view looks from (−2.4, 3.7, 1.77) towards (3, −8, −0.25) with
a 1.22 radian vertical field of view and the real insert at (0, −10, 0).
The stage camera and inspection cuts are for review, not additional room geometry.
