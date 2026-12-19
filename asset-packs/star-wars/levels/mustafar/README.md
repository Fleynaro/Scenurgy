# Mustafar · Mining complex

[Reference log](REFERENCES.md) · [Dimensioned plan](plan.svg) · [Terrain](terrain/README.md) · [Component gallery](#individual-builders) · [Tests](../../../../tests/integration/assets/mustafar.test.ts)

Open **Models → Star Wars → Locations → Mustafar · Mining complex** (`mustafar-facility`).
The ten viewpoints change the camera and inspection lighting, not the floor plan.
For rapid iteration use Mid and Standard. Choose Near with HD for desk keys,
readouts and the metalwork above the channel. Use **Remove overhead structure**
for a plan inspection. Models Flight is a free camera; it is **not** the
engine's grounded walker.

![Both sides of the mining site in one Babylon render](gallery.jpg)

## Route and elevation

![Annotated plan showing both river crossings, four gates, lift gradients and the native walk](plan.svg)

The 180 × 240 m terrain is a backdrop **and** a contact survey, not a claim
that all of the terrain can be walked. In the default recipe, the pad centre
is at (0, 0, −71). The landing court and upper crossing start at Z = −38.
The outdoor plant's 20 × 20 m deck is 4 m higher at X = 63.5. Downstream,
a split collar around the collector crosses back toward the meeting rooms.
The lower bank lies at (6, −2, 48). Coordinates are in metres, +Y upright,
+X across the river and +Z downstream.

| From             | Through                                  | To                                                                  |
| ---------------- | ---------------------------------------- | ------------------------------------------------------------------- |
| Landing deck     | Approach bridge and four-way apron       | Gated droid operations lookout or covered entrance                  |
| Covered entrance | Sliding door → central war room          | Downstream gate to the conference room, east gate to the balcony    |
| Balcony          | Elbow → balcony fork                     | Pipe → ring around the scanner → far bank pier                      |
| Far bank pier    | Gallery and first grade change           | Raised main collection plant with a centrifuge, controls and spires |
| Plant            | Second pipe and grade change             | Back to the four-way apron without retracing the first crossing     |
| Balcony fork     | Lower return, two turns, descending ramp | Walkable dry basalt shelf                                           |

![View from the landing deck toward the approach](gallery-pad.jpg)

The assembly checks all **32 occurrences and 32 joints** after casting.
One closed circuit plus terminal spurs is intentional. For each passage we
require a unique mate with the same profile, width and height, opposite
bearing and centres within 0.01 mm. There are no abandoned sockets. Joins
are tested against both the visible surfaces and the static contact mesh.

The engine's own Havok traversal test starts once on the pad and does not
reset mid-route. It takes a 1.80 m tall, 0.35 m radius capsule through the
lookout and meeting rooms, around the solid drum, up to the main collection
plant, across the return pipe and down to the volcanic shelf. It then walks
back up and returns to the starting point on the pad. All 32 owners have
to support the walker. The default walk covers **646.87 m** including
retraced legs; the edited 5 m rise, larger footprint and altered bank cover
**661.90 m**. These are measured walkthrough distances, not map diameters
or kilometres of unique passage.

## From the covered entrance to the collector

![Glazed operations lookout at the landing junction](lookout.jpg)

![Recessed service ribs in the approach](corridor.jpg)

![Three-port war room, console banks and wall instrumentation](operations.jpg)

![Raked windows and independently identified high-backed seats](conference.jpg)

![Narrow run to the branching collection arm](gallery-arm.jpg)

![Second shore and raised separation works](plant.jpg)

![Cross-river return from the high gallery](crossing.jpg)

![Dry bank and the ascent to the outer gallery](gallery-bank.jpg)

## Individual builders

Each key is both a `buildMustafarPart` name and the suffix of a
`mustafar-…` Models card. There are **20 independent Levels cards**, plus
the [Terrain card](terrain/README.md) and the combined **Locations** card.
The installed devices use the same geometry functions as the free-standing
cards. A shaft, room or console can be reviewed without materializing the map.
The cards provide editable base and variant recipes, not style switches.

| Card                              | Primary controls                                                          | Purpose                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [landing](landing-part.jpg)       | `padRadius` 13–20, `padSectors` 12–28                                     | Disc with an exact chord for the matching span; fluted skirt and approach markers             |
| [courtyard](courtyard-part.jpg)   | `railHeight`, `lavaDrop`                                                  | Four independent 3.2 × 3 m sockets and structural apron                                       |
| [dispatch](dispatch-part.jpg)     | `observation` 6–8, `shellFins`, terminal and opening fields               | Glazed launch lookout with a separate canopy and instrument bays                              |
| [corridor](corridor-part.jpg)     | `passageWidth` 5.4–8.8, `passageDepth` 10–20, `shellFins`, `fixturePitch` | Raked entry supports, longitudinal lamps and service runs                                     |
| [portal](portal-part.jpg)         | `gateWidth` 3.2–4.4, `gateHeight` 3–3.8, `gateDepth` 1.2–2                | Independent leaves parked in pockets; play the local open control in Models                   |
| [operations](operations-part.jpg) | `chamberWidth` 18–23, `chamberDepth` 15–20, `consoleBanks` 1–3            | Three thresholds with an uncluttered centre aisle, operator banks, chart wall and raised roof |
| [conference](conference-part.jpg) | `conferenceWidth` 9.4–13; window, table and chair fields                  | Seat pitch determines length, table strips and accessible circulation                         |
| [window](window-part.jpg)         | `paneWidth` 2–5, `paneHeight` 1.6–2.8, `sill` 0.9–1.4, `splay` 0.15–0.8   | Transmissive sloping panel with separate glazing, lights, frame and grilles                   |
| [light](light-part.jpg)           | `lampLength` 0.5–3.8, `lampWidth` 0.06–0.24                               | Emitting lens, not light painted onto a wall                                                  |
| [chair](chair-part.jpg)           | `backHeight` 0.95–1.55                                                    | High-backed conference seat on a contact pedestal                                             |
| [table](table-part.jpg)           | `tableWidth` 2–3.2, `seats` 4–10 per side, `spacing` 0.9–1.4              | Centreline, independent panels, inset controls                                                |
| [console](console-part.jpg)       | `bankCount` 2–5, `screenHeight` 0.42–1.02                                 | Raked screen and addressable key groups                                                       |
| [balcony](balcony-part.jpg)       | `tee`, `turnLeft`, `railHeight`, `fixturePitch`, `lavaDrop`               | Two-way turn or three-way branch on a pier                                                    |
| [bridge](bridge-part.jpg)         | `length` 2–40, `railHeight` 0.85–1.4, `fixturePitch` 1.5–3.5              | Exposed gallery on a suspended truss                                                          |
| [conduit](conduit-part.jpg)       | `length`, `pipeRadius` 1–2.2, `fixturePitch`                              | A physical flat path over round pipes, not a rounded approximation of the floor               |
| [collector](collector-part.jpg)   | `finCount` 4–10, `armHeight` 7–18, `lavaDrop`                             | Split annular walk around the drum, two arrays of metal-scanning blades                       |
| [separator](separator-part.jpg)   | `drum` 16–34, `stageCount` 3–8                                            | Centrifuge with stacked collars, radial intakes and a tapered crown                           |
| [plant](plant-part.jpg)           | `spires` 2–6 per side, drum and terminal fields                           | Upper platform, process tower and working consoles                                            |
| [liftway](liftway-part.jpg)       | `length` 16–40, `gantryRise` 2–5                                          | Raised plant transition with flush threshold plates; not an elevator                          |
| [slope](slope-part.jpg)           | `length` 8–40, `railHeight`, `fixturePitch`                               | Grade adapter to the bank, 2 m drop                                                           |

## Build and inspect

```ts
import {
  buildMustafar,
  buildMustafarPart,
  verifyMustafar,
} from "@scenurgy/star-wars-pack/levels/mustafar";

const site = await buildMustafar(
  0,
  {
    seats: 9,
    spacing: 1.15,
    chamberDepth: 18,
    drum: 30,
    stageCount: 6,
    lavaDrop: 13.5,
    gantryRise: 4.5,
    reach: 51,
    rockSeed: 619,
  },
  "hd",
);
await verifyMustafar(site); // optional full SDK audit; not a per-frame step

const portal = await buildMustafarPart("portal", 1, { gateDepth: 1.8 });
const riser = await buildMustafarPart("liftway", 1, { length: 23, gantryRise: 4.5 });
```

- [Fields and limits](recipe.ts) drive API, presets and editor together. Shared
  pigment fields are packed sRGB: `steel`, `deck`, `enamel`, `accent`. Adjust
  `wear` and `polish` independently (0–1), `intensity` (0–3) on emitting elements,
  and `shellFins` (3–8) for ribs. Rooms also support `cutaway`. Standalone
  passage width and height can change; in the combined layout they are fixed
  by the 3.2 × 3 m bank socket. Span lengths derive from mating faces.
- [Survey](layout.ts): `reach` 44–54 locates the scanner. `lavaDrop` 6–24,
  `relief` 0.6–1.6, `flowHeat` 0–1 and `rockSeed` 1–65535 feed the shared
  terrain module. `view` 0–9 selects the inspection camera only.
- [Assembly](modules.ts) returns contact and supported ports per product.
  [Rooms](rooms.ts), [fittings](fixtures.ts), [instruments](instrumentation.ts),
  [shell](casing.ts), [routes](transit.ts) and [plant](plant.ts) keep their own
  calculation and local names. The common Levels assembler transforms them
  into occurrence scopes before checking connectivity. The four independent
  sliding-gate controls are for optical inspection. Collision is the static
  open-gate survey, not live moving-body physics.
- [Terrain](terrain/README.md) supplies the ground and a separate wet survey.
  `site.hazard` is not support, a second walk surface or an HP simulation.
  The standalone Levels cards use the pack's bounded, anchored damage view.
  The aggregate, containing ground and lava, is not a destructible prop.
- `lod` 0/1/2 changes geometry; Eco, Standard, HD and Ultra HD adjust optical
  stock independently. Emissive sources are physical insets, not prelit walls.
  No navigation mesh, player spawn, dynamic lava, combat or World save is
  created. The [source log](REFERENCES.md) distinguishes observed features
  from the measured engineering plan of this implementation.

## Review

The [camera manifest](views.json) uses the actual Models meshes and Babylon
stage. The terrain has a deliberately finite edge. The default overlook
frames the opposing ridge, not a 360° skybox. The annotated plan is a
diagram of these authored coordinates, not another rendered view.

```sh
npx vitest run tests/integration/assets/mustafar.test.ts tests/integration/assets/mustafar-terrain.test.ts tests/integration/assets/gallery-modular-interiors.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs .review-mustafar asset-packs/star-wars/levels/mustafar/views.json
```

Measured with intact default geometry, HD material grade. Source bytes
include packed geometry streams and unique surface-map backings, not the
separate contacts, stage probes, mipmaps or framebuffer. These are geometry
draw counts; the review sky adds another draw.

| Mesh tier | Triangles | Geometry draws | Source bytes | Solid faces | Lava-only faces |
| --------- | --------: | -------------: | -----------: | ----------: | --------------: |
| Near      |   117,674 |            204 |    8,415,404 |      19,400 |           1,556 |
| Mid       |    61,248 |            179 |    4,937,312 |      19,400 |           1,556 |
| Far       |    27,480 |            149 |    2,849,408 |      19,400 |           1,556 |

The checked-in stills were reviewed in Chromium/SwiftShader at HD. For
memory-limited runs, the review bundle was scoped to just these cards and
their normal pack decorators, with separate contact and full catalog tests.
The command above regenerates them at a common 1280 × 720. No mobile-frame
budget or real-time fluid behaviour is implied.
