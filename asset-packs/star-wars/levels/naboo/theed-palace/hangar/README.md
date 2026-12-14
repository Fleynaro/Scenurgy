# Theed Palace hangar

[Palace](../README.md) · [Star Wars](../../../../README.md) · [Levels](../../../../../levels/README.md) · [Controls](controls.ts) · [Port contracts](ports.ts) · [Focused checks](../../../../../../tests/unit/naboo-hangar.test.ts)

![Intact Theed Palace hangar, looking aft from the starboard bow](previews/royal.jpg)

The long chrome ship is the [Naboo Royal Starship](https://www.starwars.com/databank/naboo-royal-starship), a J-type 327 Nubian, not the broad Royal Cruiser. The side berths hold [Naboo N-1 Starfighters](https://www.starwars.com/databank/naboo-n-1-starfighter). The three supplied views informed the rib profile, twin metal shafts, luminous brackets, grille banks, sockets, landing stair and dark deck. The 76 m and 11 m ships set the scale. The building dimensions are adjustable estimates, not surveyed plans.

## Babylon HD inspection

![Royal flight hall, flight-deck doors and landing stair](../../../review/theed-palace-hangar.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Assemble or inspect

In **Models → Star Wars → Levels** select **Theed Palace hangar** (`/models.html?model=star-wars%2Ftheed-palace-hangar`). The first preset removes the roof and camera-side arcade from display only. Select **Theed Palace hangar** in the preset list for the intact room shown above. **Vacant hall** removes both ship families. Assembly does not depend on preset names.

| Independent builder                                                                  | Function in this assembly                                                         |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| [Vault bay](vault-bay/README.md)                                                     | A repeatable ceiling, arch, piers and sconces                                     |
| [Docking alcove](docking-alcove/README.md)                                           | One curved pocket with independently addressable receiver tiers                   |
| [Service deck](service-deck/README.md)                                               | One floor, track and drain section                                                |
| [Boarding stair](boarding-stair/README.md)                                           | A moveable-by-composition, stationary stair from sill to deck                     |
| [Naboo Royal Starship](../../../../spacecraft/ships/naboo-royal-starship/README.md)  | A separate provider, with four actual skid contacts and an optional boarding sill |
| [Naboo N-1 Starfighter](../../../../spacecraft/ships/naboo-n1-starfighter/README.md) | A separately built, named instance per occupied pocket                            |

![Bronze and chromium N-1 seated in a receiver](previews/n1.jpg)

```ts
import {
  buildNabooHangar,
  buildTheedModule,
  matingPose,
  verifyTheedConstruction,
} from "@scenurgy/star-wars-pack/levels/naboo-hangar";

const room = await buildNabooHangar(0, {
  flightGate: true, // plug the aircraft opening, not the pedestrian approach
  approach: false, // leave the actual rear passage ready for an external link
  portalX: -8,
  tiers: 3,
  eastRack: 1,
  westRack: 0.5,
});
const report = await verifyTheedConstruction(room.construction, room.intact, room.plan.c);
const vault = await buildTheedModule("vault", 1, { pitch: 14 }, false);
const deck = await buildTheedModule("deck", 1, { pitch: 14 });
const seat = vault.ports.find((p) => p.id === "hangar.floor");
const base = deck.ports.find((p) => p.id === "hangar.bed");
if (seat && base) {
  const deckTransform = matingPose(seat, base);
  // Apply to the child's meshes and ports together when composing.
}
```

## Entry, clearance and coordinate frames

Right-handed metres: +Y up, finished floor Y = 0, +Z toward the open flight end, +X starboard. Defaults give a 48 × 104 m central deck with a 19 m spring line. `planNabooHangar` exposes the architectural reservation (`bounds`, excluding the external run), solved bays, gear contacts, named mounts, flight aperture and pedestrian link. Changes are validated before writing geometry. A 76 m yacht needs ≥82 m between ends. A pair requires its own bay. An incompatible stair is refused instead of stretched.

- **Pedestrian approach:** the [rear bulkhead](bulkhead.ts) is built around a real hole. The default `plan.socket` is a 4.2 × 3.8 m square-profile Levels mouth at (9, 0, −52) facing −Z, yaw −π/2 from +X. `plan.passage` is the native v1 `levels:Passage` attachment. `approach` enables the normal Levels corridor builder; its far end may taper, bend and change profile. With it off, attach an independent run using `matchPassageEndpoint`, preserving the finished floor, orientation and inner section. A 10 m local anchor reserves the approach, not a phantom duplicate room. The host must reserve the rest of the architectural envelope.
- **Flight end:** `plan.flight` is a profiled structural joint at (0, 0, 52). `flightGate` inserts an opaque shutter and contact mesh matching all 24 arch facets and consumes that joint. The static shutter is not a second pedestrian link.
- **Module joints:** unlike Levels, the [native architectural frames](ports.ts) face +Z, clocked by +Y. `matingPose` solves parent × half-turn × inverse(child). `verifyMate` checks the actual placed mates, including width, section, version, rotation and origin. Adjacent vault pieces must share the crown exponent as well as the span. Give non-final vault modules `terminalFrame = false` so the next bay owns their shared arch.
- **Parking:** the N-1 is transformed from the ship's own tail port, not its bounding-box centre. Its hollow receiver clears the first 35 cm of tail. The yacht supplies the 1.65 m starboard sill at (3.6, 3, 22) and actual pad footprints. Landing contacts and display mounts are geometric evidence, not simulated weight limits or moving machinery.

![From the connected Levels passage](previews/entrance.jpg)

| Open flight end, outside looking in      | Closed shutter, inside looking out      |
| ---------------------------------------- | --------------------------------------- |
| ![Flight arch](previews/open-flight.jpg) | ![Closed shutter](previews/shutter.jpg) |

## Parameter families

The [single source of ranges, steps and defaults](controls.ts) also generates each independent editor. Colour controls are packed sRGB8. These names refer to primitive features, not era or style labels.

- `bays` (3–10), `pitch` (11–16 m), `span` (42–70 m), `spring` (14–26 m), `rise` and `archPower` set the volume. `ribWidth`, `ribDrop`, `pier`, `flutes`, `lights` and `lampLength` detail each vault.
- `recess`, `curvature`, `tiers`, `panels` and `receiver` control the arc and service fittings. `pairs` selects 0–4 opposed N-1 pairs. `eastRack` and `westRack` independently select a normalized low-to-high socket. `bronze` swaps an editable child finish for the standard yellow. `royal` installs the central ship, `boarding` adds its stair.
- `tracks`, `railWidth`, `panelRows`, `lanes`, `inset` and `pinSpacing` control deck divisions. `stairHeight`, `stairWidth`, `stairRun`, `steps`, `landing` and `handrails` control the separate stair. Height and width must match the sill when docked.
- `portalX`, `portalWidth`, `portalHeight` set the pedestrian cut. `approach`, `corridorLength`, `bend`, `endWidth`, `endHeight` and `endProfile` set the external Levels sweep. `flightGate` and `gateLeaves` (2–12 in pairs) are separate.
- `stone`, `alloy`, `floor`, `brass`, `light`, `glow` and `wear` control PBR finishes, emissive lenses and stone dust. Neither lighting nor parked ships are painted on the floor or arcade. `lod` selects one representation. `cutaway` is a presentation mask; the physical contract stays intact.

| Midnight gallery: pointed, deeper, cool, four racks | Copper drydock: wide, shallow, empty, one tier |
| --------------------------------------------------- | ---------------------------------------------- |
| ![Asymmetric berth heights](previews/gallery.jpg)   | ![Warm copper workshop](previews/drydock.jpg)  |

## Evidence and limits

The room composes ordinary indexed draws by response and inspection section, preserving per-occurrence optical slots, ownership, parent poses and material/substance separation. [Limestone](limestone.ts) uses one shared 256 / 128 / 64 square diffuse atlas, not dozens of live lights. The [SDK audit](assembly.ts) checks the actual intact geometry. `contact` is the static triangular architectural and corridor surface; the child ship colliders are separate SDK proxies. A clipped display is not a different physical recipe.

| Default intact room with approach, yacht and six N-1s |      Near |    Medium |       Far |
| ----------------------------------------------------- | --------: | --------: | --------: |
| Triangles                                             |   175,880 |    90,758 |    40,774 |
| Vertices                                              |   241,706 |   126,213 |    57,075 |
| Mesh bytes including UV, RGBA and shared atlas        | 7,878,544 | 4,035,468 | 1,825,948 |
| Resident parts                                        |     4,886 |     3,650 |     2,026 |
| Contact triangles                                     |     5,670 |     5,670 |     5,670 |

The composite refuses more than 350,000 triangles or 32 MiB in resident visual buffers. It is an inspectable static assembly, not a persistent World publication or a mobile benchmark. The approach does not place unrelated external scenery.

Reproduce with `npm run dev` and the Models cards, or `npx vitest run tests/unit/naboo-hangar.test.ts` for CPU probes, held-out geometry, refusal cases, invariant contact and all three SDK validations. Images are genuine local Chromium WebGL2 renders of these models using the app's `createViewer`, studio light at 1, grid off. Interior captures use the intact preset and a custom inspection camera, not the exterior thumbnail view: hero eye (19,15,50), target (−4,5,16), vertical FOV 0.75 radians; N-1 eye (13.6,11.5,35.25), target (26,8.1,32.5), FOV 0.652. Variation views disable the section cut.
