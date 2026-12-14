# Invisible Hand · Express Turbolift

A continuous shaft connecting two different decks of the [Invisible Hand](https://www.starwars.com/databank/invisible-hand), with a separate, attachable landing at each end. The supplied section and shaft image guide the arrangement, dark segmented cladding, continuous guides, round white diffusers and alternating blue and red signals. The 45 m rise is an editable scene dimension, not a claim about the ship's canonical dimensions. No character or other room is baked into this builder.

![Looking down from the observation deck through the plated well](view.jpg)

| Up the same well from just above the parked car             | Two separate lobby floors, inspection skin removed   |
| ----------------------------------------------------------- | ---------------------------------------------------- |
| ![Reverse view showing continuous guide rails](reverse.jpg) | ![Both connected stations in section](elevation.jpg) |

## Babylon HD inspection

![Express well from the upper landing](../../review/hand-express-turbolift.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Two real passage ports

```ts
import {
  planExpressTurbolift,
  buildExpressTurbolift,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolift-shaft";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";

const incoming = await buildTransferCorridor(2, { turn: 23, length: 11 });
const plan = planExpressTurbolift({ deckRise: 53.1, dockedLevel: 2 }, incoming.run.b);
const shaft = await buildExpressTurbolift(1, plan.c, incoming.run.b);
const outgoing = await buildTransferCorridor(2, { turn: -14, length: 9 }, shaft.mouths[1].socket);
```

- Coordinates are metres, +Y up. The default entry is centred on the finished floor at the origin, facing +Z. Walking in moves towards −Z. An optional lower room-side socket replaces the default position, bearing, width, height and profile without snapping; explicit conflicting dimensions require a Levels adapter.
- `mouths[0]` is the lower room (`landing.1.entry`); `mouths[1]` is the upper room (`landing.2.entry`). Each has its own native `socket` and required `port` of type `levels:Passage` v1. Both face into their respective passage. The same XZ coordinates and yaw carry up the shaft; only the second floor's Y changes. Mate both, or close any unused external mouth in the assembly. There is no second lobby or overlay shaft to add.
- [The local bank](../turbolifts/README.md) owns the door profiles, slatted car, controls and walkable sills. The [plan](plan.ts) reuses the resolved bank cross section and translates the second landing by the difference in storey rise. The cabin is never stretched. [Well fabrication](wells.ts) fills only the pit, interdeck return and head above the landings on the lobby side. Each physical partition is emitted once. There is no hidden floor between stations.
- A car can be staged at the bottom or top, with the hatch open or shut, or omitted. Every empty bay has solid closed leaves. This is a **static** model: no call logic, moving platform, teleporter or traversable walking edge up the shaft. Lights are PBR emissive surfaces, not a promise of indirect illumination.
- `complete` is the intact set of batched meshes for construction. `meshes` is the same set or its survey subset. The cutaway removes selected roofs and the right outer wall for viewing only. `contact` is flat, unindexed XYZ triangle soup tied to a SHA-256 static collider. It covers shell, main partitions, flooring, thresholds and closures, not small reliefs, light rims or inset guide details. Ports and physical geometry do not depend on inspection mode or LOD.

| Main deck: walk-in car                                                 | Upper deck: empty bay closed                       |
| ---------------------------------------------------------------------- | -------------------------------------------------- |
| ![Open hatch with continuous threshold at the lower landing](base.jpg) | ![Upper hatch, closed with a zigzag lock](top.jpg) |

## Controller reference

All 46 controls are independent recipe inputs. The three browser examples are editable sets of values, not object-style branches. The full bounds, increments and defaults are in [the shaft schema](plan.ts) and [the inherited stock schema](../turbolifts/plan.ts). See also the [bank control table](../turbolifts/README.md#editable-controls).

| Controls                                                                                            | Meaning                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deckRise`, `tail`                                                                                  | Finished floor interval 25–96 m; 0–14 m extra pit allowance below the lower deck. Two stops only.                                                                       |
| `panelPitch`                                                                                        | Desired shaft course height 3.5–8 m. Use nearest integer count over the full height including pit and crown; divide once again for the exact repeat, leaving no sliver. |
| `guideInset`                                                                                        | Centreline to guide axis as a fraction of well depth (0.21–0.34). A 14 cm track fits the smallest 20 cm side gap.                                                       |
| `lampRadius`, `blueCadence`, `redCadence`                                                           | 0.07–0.19 m white lens radius. Independently put a blue recess and red rail marker at every Nth course (1–5).                                                           |
| `bays`, `spacing`, `dockedBay`, `dockedLevel`, `dockedOpen`                                         | 1–3 parallel wells, gap, parked bay (−1 last, 0 none, positive existing bay), floor (1 or 2), and its door.                                                             |
| `profile`, `portalWidth`, `portalHeight`, `lobbyDepth`                                              | Native square, chamfer, round, vault or arch mouths, clear dimensions and approach depth.                                                                               |
| `headroom`, `doorWidth`, `doorHeight`, `doorRadius`, `reveal`, `grilleCount`, `arrows`, `cylinders` | Internal header clearance, bay aperture, corner fraction, throat depth, louvres, indicators and service columns.                                                        |
| `carDepth`, `returnWidth`, `overhead`, `rows`, `slats`, `fanScale`, `legends`                       | Car length, space either side of the entrance, overhead clearance, light rows and blades, ceiling oval and control lettering.                                           |
| `ringScale`, `pitch`, `strokes`, `seed`                                                             | Landing ring ratio, floor seam spacing, marking count and deterministic variation.                                                                                      |
| `panelTint`, `frameTint`, `deckTint`, `lampTint`, `statusTint`, `codeTint`                          | sRGB integers for alloy plates, frames, deck, guide lights, blue locators and red markers.                                                                              |
| `glow`, `wear`, `gloss`                                                                             | Diffuser emission 0–2.5, plate weathering and polish 0–1.                                                                                                               |
| `lod`, `cutaway`                                                                                    | Browser detail 0/1/2 (first argument in direct builds) and visual inspection skin.                                                                                      |

![Upper transfer: two shafts, wider round approach, car upstairs](duo.jpg)

## Picking, detail and verification

Every visible finish range has a surface slot, material, optical response and part in its well or landing tree. Example: `shaft.well.1.left.course.2.lamp`, `shaft.well.1.spine.course.2.locator.lens` and `shaft.well.1.left.course.2.signal.glass` resolve separately even when the renderer batches all their peers. The [catalog addition](identity.ts) identifies the fixed installation; it reuses the shared [turbolift symbols](../turbolifts/identity.ts) rather than duplicating substances and roles.

Measured intact **Observation tower**, excluding contact and JS object overhead from render bytes. LOD0 uses raised lantern rims and vent returns; LOD1 reduces the optics to flat rings and omits small recesses; LOD2 keeps the guide cross-section, light positions and door contours, dropping fine ribs and reducing lens segments to six.

| LOD | Triangles | Render bytes | Draws | Parts | Contact triangles |
| --- | --------: | -----------: | ----: | ----: | ----------------: |
| 0   |    13,492 |      814,392 |    24 |   647 |               380 |
| 1   |     9,548 |      575,976 |    24 |   594 |               380 |
| 2   |     4,288 |      256,176 |    23 |   331 |               380 |

The 96 m, three-well, densest marker stress case reached 50,482 triangles, 2,960,556 bytes and 7,785 construction records. Hard provider bounds: 96,000 triangles, 7,200,000 render bytes, 8,192 records. No mobile frame-time claim.

Run `npx vitest run tests/unit/invisible-hand-express-turbolift.test.ts tests/unit/invisible-hand-turbolifts.test.ts` from the repository root. Tests check independent nearest optical and solid hits through native apertures and the long well, rotated non-grid dimensions, both corridor attachments, labels under occlusion, empty and occupied bays, clear sill, SDK coverage, bounds, determinism and the LOD/cutaway invariants.

To reproduce the pictures use `npm run dev` → **Levels → Invisible Hand · Express Turbolift**. Captures here use the Babylon viewer in Chromium WebGL2 software rendering, studio light, grid off, LOD0, 1440 × 810. Coordinates below are local eye → target and vertical field of view in radians. The down-shaft camera was additionally inspected at the same coordinates in LOD1 and LOD2.

| View   | Example and inspection     | Eye → target; FOV                           |
| ------ | -------------------------- | ------------------------------------------- |
| Down   | Observation tower, intact  | (0.2, 44.35, −9.3) → (−0.6, 18, −9.8); 1.41 |
| Up     | Observation tower, intact  | (−0.9, 6, −10.53) → (0.49, 18, −8.97); 1.48 |
| Side   | Observation tower, cutaway | (50, 29, 14) → (0, 25, −6); 1.04            |
| Bottom | Observation tower, intact  | (0.3, 1.7, 0.8) → (0, 2.1, −10); 1.06       |
| Top    | Observation tower, intact  | (1.4, 46.6, −0.2) → (−0.25, 47, −7); 1.15   |
| Twin   | Upper transfer, cutaway    | (13, 39, 9) → (0, 33, −8); 1.13             |

**Models interactions.** Choose **Sealed travel** to move the installed cabin
between its surveyed lower and upper positions. Both landing doors stay closed;
an open parked bay or a completely vacant shaft does not expose a travel control.
This is independent of the surrounding shaft and is not World transportation or
an automatic door interlock. The original static contact recipe is unchanged.
