# Procedural ships

[Vehicles](../README.md) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Builder plan](../../../docs/BUILDER_ARCHITECTURE_PLAN.md)

Open **Vehicles → Ships and boats** at `/models.html?model=vehicles%2Fprocedural-ships`. The [48 examples](presets.ts) are complete editable snapshots, not a list of allowed types. They include a wherry, skiff, longship, cog, dhow, junk, barque, clipper, yacht, catamaran, trimaran, paddle steamer, packet, ferry, tug, trawler, tender-equipped liner, work platform, tanker, bulk and container shipping, research and wind-assisted transport. Seven supplied reference views informed proportions, rigs, sheer and cargo arrangement. No imported hulls or image-based geometry.

![Gallery cards in preset order](thumbnails.jpg)

## Inputs and composition

Import `@scenurgy/vehicles-pack/ships`. Install [shipsManifest](catalog.ts) with the usual pack pin and `linkShip(pin)`. Ask for `ships:Ship` via `ships:watercraft`, design `ships:loft-v1`. For example, this independent mix is not a preset:

```ts
const p = parameters({
  length: 94,
  beam: 19,
  hulls: "trimaran",
  housePosition: 5,
  houseLength: 22,
  entrance: "through",
  doorBias: 35,
  rig: "wing",
  mastHeight: 32,
  cargo: "containers",
  cranes: 1,
});
const stations = layout(p); // optional dimensional preflight, no rendering
```

[132 controls](parameters.ts) provide typed choices, defaults, increments and ranges in seven groups. The Gallery adds seed and LOD. Scales are metres, percentages of labelled datums, degrees and packed RGB. Sparse input fills missing values; unsupported fields, invalid enum values and off-grid numbers fail explicitly. Turn hidden controls back on to recover their prior values. Prepared recipes seal every control, variation, construction and catalog pin; neither preset names nor an external setting choose the algorithm.

- **Hull lines:** 6–420 m length, 2–72 m beam, 0.2–30 m draft, one to three hulls. Independent bow and stern profiles, bottom section, flare, keel, sheer, aperture inserts, external frames and stripe placement.
- **Deckhouse and galleries:** 0–10 levels, 12–68% length, longitudinal placement, setbacks, taper, glazing, swept bridge, galleries, raised ends and transom platform.
- **Access and empty space:** `interior` defaults to true. Choose aft, forward or both entrances, 0.85–4.5 m clear width, 1.95–3.6 m clear height, side shift, frames, lining, planks and ribs.
- **Spars and cloth:** zero rig, square, barque, fore-and-aft, lateen, junk or rigid wings. One to five masts, independently adjustable height, bracing, cloth spread, belly, headsails, yards, stays and flags.
- **Machinery and topsides:** funnels and bands, side wheels, oars, roof frames, arches, tower, domes, sunshade and markings. These are static silhouettes.
- **Working deck:** stacks, hatch covers, tank and pipe groups, car garage or net reels; davits, cranes, rail stock, fenders, tender count, lights and mooring posts. A seeded address per bay, lane and layer varies cargo fill and paint without perturbing the hull.
- **Substances and coatings:** steel, oak, alloy or composite stock independent of appearance. [PBR bindings](materials.ts) separate roughness, clear coat, wear, opacity and surface frequency from physical and optical meaning.

## Construction and access

Local +Z points towards the bow, +X starboard and +Y up from midships at the waterline. [Layout](layout.ts) evaluates stations from zero aft to one forward. Independent power tapers, section curves, longitudinal rake and sheer supply [shell and deck](hull.ts) from the same points. The end tenths rise while the central deck is level. Each float has its own closed keel. [House tiers](house.ts) shrink relative to the original footprint. [Rigging](rig.ts), [working loads](work.ts) and [deck fittings](deck.ts) use that plan, not one another's render buffers.

The lowest enclosed tier is an **empty, directly enterable deckhouse**, not a furnished ship. No ladder or step intervenes between the exterior landing and room. The planner reserves two clear landings (at least 0.8 m), fits the door within the side lining and subtracts the opening from the contact shell. A 20 mm contact overlap each side of deck seams prevents a ray falling between tangent boxes. The deck, side walls, jambs, header and ceiling remain structural contacts independent of camera distance.

- With `interior: true`, only near emits the interior floorboards, side lining, ceiling and ribs. Mid and far do not run their draw callbacks or create interior draws or decorative colliders. The exterior opening, structural contacts and entry port persist so changing camera distance cannot trap an occupant.
- With `interior: false`, neither room parts nor entry ports exist; the exterior end wall closes the passage. For a completely open boat choose `decks: 0` and disable interior. A request for a room on such a boat, inadequate headroom or contradictory fit is rejected, not silently squeezed.
- Upper galleries and below-water volumes are exterior geometry only. This provider does not claim navigable upper floors, a pier-to-boat route, a moving physics body, seaworthiness, working machinery, destruction or navigation AI. Collision boxes model walking on the central deck and entering the room, not every accessory or underwater surface. Arbitrary artistic combinations are not certified free of accessory intersections.

[Construction](construction.ts) separates durable identities such as `vessel.house.aft.head`, `vessel.mast0.foil` and `vessel.load.bay0x0x0` from the [batched geometry](mesh.ts). Material ranges preserve exact slot, parent, pose and optical stock. The dark hull inserts are opaque; deckhouse glazing is transmissive. Deck support, entries and mooring locations use the common SDK. A distant representation keeps omitted logical IDs, not fictitious hits.

## Detail and verification

The [provider](builder.ts) prepares only a bounded declaration list, then counts and allocates the requested level. Sampling uses 60/30/10 longitudinal spans; sail subdivisions shrink from 9×6 to 5×3 to 2×1. Mid drops small details; far merges window runs and cargo stacks. Work scales with requested panel samples and repeated items, not displacement or square metres of ocean. The writer respects host allowances and per-level ceilings of 112,000/42,000/15,000 triangles and 84 bytes per permitted triangle. Excessive requests can return `BudgetExceeded`.

Measured over all 48 cards via the actual Gallery provider. Bytes count position, normal and index buffers, not metadata or GPU residency. Logical part count ranges from 18 to 1,798. These desktop measurements are not mobile frame-time evidence.

| LOD  |    Triangles |     Vertices |             Bytes | Draws |
| ---- | -----------: | -----------: | ----------------: | ----: |
| Near | 3,644–30,542 | 7,288–65,852 | 196,776–1,763,700 |  6–22 |
| Mid  | 1,348–19,390 | 2,696–41,384 |  72,792–1,109,556 |  6–20 |
| Far  |    260–2,269 |    520–4,615 |    14,040–124,374 |  5–14 |

White barque, 1.45 m door, **Save PNG** in Chromium/SwiftShader. Rows are near, mid, far; columns perspective, front, back, left, right. The cloth and spar outline survive while small lines and hull inserts disappear.

![Three levels from the Gallery's five camera positions](levels.jpg)

Run from the repository root:

```sh
npm run test:builder -- --provider procedural-ships
npx vitest run tests/unit/ship-layout.test.ts tests/integration/assets/ship.test.ts tests/integration/assets/ship-gallery.test.ts
npx playwright test tests/browser/ships.spec.ts --project chromium-reference
```

The [layout sweep](../../../tests/unit/ship-layout.test.ts) covers 120 mixed profiles. [Worker and contact probes](../../../tests/integration/assets/ship.test.ts) include forged recipes, actual triangle hits, 67 native floor rays and a 1.8 m tall, 0.6 m wide Havok capsule crossing a 15 m room both ways. Offset, over-height and closed-wall controls must block. [The matrix](../../../tests/integration/assets/ship-gallery.test.ts) checks distinct opaque silhouettes, exact range coverage, LOD savings and a non-catalogue combination. [The browser fixture](../../../tests/browser/ships.spec.ts) checks the atlas, toggles, preserved controls and all 15 downloads. On a headless host without a gamepad service set `SCENURGY_NO_GAMEPADS=1` for that fixture.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Ships and boats · Riviera 27**

![Ships and boats, Riviera 27, rendered in the asset inspector](../previews/hd/procedural-ships.jpg)

## Live showroom fittings

Use Models to raise the oars around their rowlocks, rotate a fitted
paddle assembly through a full 0–360° stroke without turning its guards, or retrieve individual
derrick lines from the tip. On mixed paddle-and-oar refits both motions are withheld because the equipment shares an envelope.
Port and starboard running lights switch independently with
their own lenses. Controls follow installed stock, not the vessel name:
Far does not expose the coarse guard or absent lamps as moving parts.
There is no cargo simulation, sailing or change to signed World physics.
[Geometry checks](../../../tests/integration/assets/vehicle-fittings.test.ts)
cover these controls and verify that bare configurations stay inert.
