# Star Wars spacecraft

[Star Wars pack](../README.md)

- **[Fleet guide and orbital worlds](battle/README.md)**: every flight drawing by service period, faction and duty, including independent vessels, proposed designs and five procedural world assets.
- **Ships:** [Arclight](ships/cruiser/README.md), [Venator](ships/venator/README.md), [Invisible Hand](ships/invisible-hand/README.md), [Millennium Falcon](ships/millennium-falcon/README.md), [LAAT/i](ships/laat/README.md), [Munificent](ships/munificent/README.md) and [Imperial Star Destroyer](ships/star-destroyer/README.md).
- **Imperial starfighters:** [TIE/ln Fighter](ships/tie-fighter/README.md), [TIE/IN Interceptor](ships/tie-interceptor/README.md) and [TIE/sa Bomber](ships/tie-bomber/README.md), sharing a [fitted pilot cell](shared/tie/README.md).
- **Rebel starfighters:** [T-65 X-wing](ships/x-wing/README.md), with folding S-foils and a detachable astromech.
- **Patrol craft:** [Slave I · Firespray-31](ships/slave-i/README.md), with a boarding ramp, a cargo hold and a cockpit.
- **Naboo spacecraft:** [Naboo Royal Starship](ships/naboo-royal-starship/README.md) and [Naboo N-1 Starfighter](ships/naboo-n1-starfighter/README.md).
- **Stations:** [Death Star](stations/death-star/README.md).
- **Shared implementations:** version-aware [exterior recipes](shared/exterior.ts), paint and common ship controls.

Folder paths do not form part of saved recipe identities. Public operations, stable provider IDs and Models URLs are exported by the pack unchanged.

The [Eta-2 Jedi Starfighter](ships/eta-2-jedi-starfighter/README.md) and [Vulture Droid](ships/vulture-droid/README.md) are standalone ships used in the [Invisible Hand Main Hangar](../levels/invisible-hand/main-hangar-scene/README.md).

## Standalone flight profiles

A game can query [the light catalog](flight-catalog.ts) without importing the Models registry or building an entire hangar. Each ship owns its own profile next to its construction, for example [the T-65](ships/x-wing/flight.ts) and [the LAAT/i](ships/laat/flight.ts). The loader is not in the menu DTO. To add another ship, author its tuning, visual cue and optional seat adapter in its own folder, then register it explicitly. A generic station or a deck prop is not a playable ship.

```ts
import { flightProfiles, supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { flightCard, buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";

const id = "x-wing";
if (supportsFlight("star-wars/" + id)) {
  const card = await flightCard(id);
  const ship = await buildFlight(id, {
    preset: "Blue · Cruise", geometry: "high", lod: "near",
  });
  // ship.pilot is absent unless this exact drawing contains its seat.
}
```

- **Recipe.** [The assembler](flight.ts) accepts a bare card ID. It validates a named preset and any edited `values` against the same fields as Models. A fresh launch can retract landing gear or close a troop door. An explicit preset or edited value takes precedence. `lod` picks a distance schedule independently of `geometry` (Eco, Standard, High, Ultra). `damage: true` requests the existing transient fracture projection; otherwise it is absent. No saved World recipe or manifest changes.
- **Handling.** `thrust`, `speedLimit`, `turnRate` and `mass` are authored game acceleration, maximum speed, angular response and relative weight. `emission` is a fictional visual motif: RGB, shape, repeat interval and lifetime in seconds. The separate `engines` field contains only installed throttle circuits, never a navigation or cockpit light. The autonomous Vulture and Royal Starship have no matching engine circuit.
- **Placement.** Builder-local metres, +Y up and +Z forward. Subtract the same `center` from meshes, seat, eye and contact boxes when using a centred game pivot. [The survey](shared/flight-survey.ts) bounds indexed triangles in a 4 × 4 horizontal grid once during preparation. Each triangle contributes to one box including all three corners, so bounds may overlap. These are conservative arcade envelopes, not triangle contacts. Rebuild after a different pose or assembly; they do not follow moving joints or reflect live breakage.
- **Crew.** Use the returned `pilot`, **not** the profile capability flag or lore, before mounting an occupant. Omitted interiors and cheaper distance schedules can remove the seat. Exterior-only profiles carry a `reason`: a bridge level, docking cradle or painted viewport is not a chair. `floor` and `toeStop` are optional absolute Y and Z limits of the local footwell, not offsets or a full cabin collision model.
- **Identity.** The registration step attaches a read-only `profile.lore` dossier and the Models projection prefixes the ship's description with it. [The illustrated source builders and fleet ledger](battle/README.md) separate the real drawing, historical variants and scenario duty. Flight admission always comes from an installed loader, never prose or proposed classes.
- **Checks.** [Flight integration tests](../../../tests/integration/assets/star-wars-flight.test.ts) cover registration, opt-in damage, presets, pilot mounting, engine isolation and near/far regions. The 23 fresh Standard geometry samples contained 6–83 Near batches, 5–56 Mid and 4–39 Far before service partitioning. These are provider mesh counts, not frame-rate estimates or rendered draw totals.

## Drive lighting

Use [the worker projection](shared/flight-exhausts.ts) via `asset.exhausts`.
Each point samples a rated, visible drive aperture in the selected drawing.
Subtract `center` from positions only; directions rotate as local unit vectors.
The colour is packed hot sRGB, even when the engine starts cold. A plume
uses a radius in metres, not a percentage of the whole ship. One long slot
or curved ribbon supplies multiple samples; concentric finishes collapse to
one aperture. The [coverage tests](../../../tests/integration/assets/space-exhaust.test.ts)
also check parked poses, customized colours, and absence on non-engine lights.

## Optical groups

Each opted-in `ships/*/flight.ts` drawing supplies exact part IDs to the
[worker-side projection](shared/flight-flashes.ts). This follows folded foils,
the cockpit lid, size controls, the parked frame and omitted detail. Use
`asset.groups` from the actual build, not just the catalog profile. A group
contains optical points in the same provider coordinates as the pilot, and
outward unit vectors. Subtract the flight centre only from points. The first
group combines the remaining banks if multiple banks are present. This is
visual data, independent of game contact, physics, colour overrides and health.

[Coverage tests](../../../tests/integration/assets/space-flashes.test.ts)
check all default drawings. The projected groups represent the four X-wing
tips, Y-wing nose and dorsal pairs, ARC-170 wing pair, common TIE Fighter
and Bomber pod trim, Interceptor wing plugs, Slave I paired trim, CR90
drums and shoulder trim, and the two Venator banks. The [X-wing](https://www.starwars.com/databank/X-Wing-Starfighter)
and [ARC-170](https://www.starwars.com/databank/arc-170-starfighter)
Databank entries inform the wing labels; the game does not depict every
canonical effect, including the ARC-170 rear position.

### Additional drawing survey

The other fourteen flight drawings were checked against the references
below. The links identify the fictional ship and its visible trim; the
chosen attachment to a particular mesh is our **visual interpretation**,
not a claim that the source specifies exact coordinates. No copied art.

**Eight more projections** (17 of 23 default Near drawings in total):

- [Naboo N-1](https://www.starwars.com/databank/naboo-n-1-starfighter):
  two narrow dark inlays follow the actual chrome nose loft, not the engines.
- [Eta-2](https://www.starwars.com/databank/eta-2-jedi-starfighter):
  use the ends of the existing segmented inner rims, not the outer fins.
- [Delta-7](https://www.starwars.com/databank/delta-7-jedi-starfighter):
  the two existing forward caps on the low wing blisters.
- [LAAT/i](https://www.starwars.com/databank/Republic-Attack-Gunship):
  two existing chin lights, now independently named in the furnished
  projection. These are present even at Far.
- [Lambda](https://www.starwars.com/databank/Imperial-Shuttle):
  two inset pairs on the forward hub faces. This does not represent every
  position mentioned by the Databank. They stay on the fixed hubs.
- [Millennium Falcon](https://www.starwars.com/databank/millennium-falcon):
  [the licensed model](https://www.lego.com/en-us/product/millennium-falcon-75192)
  distinguishes upper and lower crowns. Our simplified saucer has two
  existing raised strips per crown, not four. The survey accepts a strip
  only when all eight of its indexed corners are present in the combined
  hull batch. It never averages the saucer or adds geometry to it.
- [Munificent](https://www.atomicmassgames.com/character/separatist-alliance-fleet-starter/):
  two already named exposed rail ends above the recessed foredeck. Like
  the Falcon trim these survive every distance schedule.
- [Vulture](https://www.starwars.com/databank/vulture-droid):
  [the official image](https://lumiere-a.akamaihd.net/v1/images/databank_vulturedroid_01_169_6ef9fd50.jpeg)
  informs the choice of the split-wing cleft. Four small inlays follow
  the actual wing width, span and taper at Near and Mid. They disappear
  at Far, leaving the forehead sensor, wing tips and open slot alone.

**No projection yet** is a modeling limit, not a declaration that a ship
is unarmed. In particular:

- [Imperial Star Destroyer](https://www.starwars.com/databank/imperial-star-destroyer):
  broad housings and panels do not identify individual luminous ends.
- [Invisible Hand](https://www.starwars.com/databank/invisible-hand)
  and [Lucrehulk](https://www.starwars.com/databank/trade-federation-battleship):
  no verified individual tip in the exterior projection. Interior objects,
  landing-gear parts and docking apertures are not substitutes.
- [Acclamator](https://www.atomicmassgames.com/character/galactic-republic-fleet-starter/):
  the licensed Armada reference identifies the miniature but does not
  establish a match to the decorative ribs on the procedural model.

**Deliberately excluded:** [Naboo Royal Starship](https://www.starwars.com/databank/naboo-royal-starship)
is explicitly unarmed. [Arclight](ships/cruiser/README.md) is a project
original with no authored optical group, not a licensed reference design.

## Flight damage

In **Models**, open a standalone spacecraft, choose **Flight mode** and switch
on **Enable damage**. It is off by default. A landing pose, folded wings or a
detached Core Ship are surveyed as built, not substituted with the default
shape. Use **Reset damage** to restore the original inspection. This does not
persist edits into World saves.

The [airframe records](shared/fracture/frames.ts) cover the 21 other ships
and the station. The Venator retains its dedicated construction recipe.
Each record lists load paths by stable part ID and identifies physical
finishes from its own kit. The [stock projection](shared/fracture/stock.ts)
measures only indexed geometry in the selected LOD. A combined legacy
drawing can contain both metal and glazing: the projection splits their
**hit ranges**, not their draw calls. No extra polygons, section textures or
fracture graphs are prepared for an ordinary inspection.

- Paired shell regions reveal dense metal stock. Open cabins, ramps and the
  gaps between parts are not filled by a solid bounding box.
- Brittle panes retain their original tint and transparency when released;
  flexible trim and thin collectors do not prop up a broken airframe.
- The TIE array load paths include the collars, spoke rails and outer frame.
  The two sides can separate independently. Exposed small fittings follow
  measured contact with surviving geometry. This is a geometric approximation,
  not a physical strength simulation.

[Flight regressions](../../../tests/integration/assets/spacecraft-fracture.test.ts)
check old settings, three independent detail levels, dry geometry, cockpit
fragments, separated array geometry and a capital-ship cut. They exercise
standalone Models builds, not copies embedded in a level or persistent World
damage. Repeat with:

```sh
npx vitest run tests/integration/assets/spacecraft-fracture.test.ts
```

## Native Gallery review

The [flight and parking profiles](../gallery.ts) share the same geometry. Switching `gear` on the Eta-2 or `landingGear` on the royal yacht changes the stage without checking a preset name. The Vulture keeps its static display pose. Flight cameras look from an elevation of 0.36 rad, deck cameras from 0.27 rad. **Scene view** fits the indexed vertices at the current aspect ratio; the subject stays inspectable from other angles.

In **Models**, select the indicated preset, set **Scene** on, **Studio** at 100%, **HD**, Grid off and **Views → Scene view**. The geometry is still the chosen LOD. The [pack registry](../gallery.ts) only supplies a presentation hint; turning context off restores the neutral inspector. These are native 1536 × 864 Babylon captures from Chromium 134/SwiftShader, not source textures or pre-lit assets. They are visual references, not byte-level goldens.

Run the [capture tool](../../../tools/provider-fixtures/asset-review.mjs) from the repository root with a **new** output directory. The [review plan](hd-review.json) uses zero-based preset indices. Compare the raw frames with the builder pages below before replacing a reviewed image.

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-sw-spacecraft asset-packs/star-wars/spacecraft/hd-review.json
```

Numbers below are measured on the displayed presets. The three triangle counts come from independently built near, medium and far projections. Mesh bytes and batches describe only the **near** subject, not the camera, lighting, shadow passes or GPU allocations. The HD inspection used one 2048² shadow map and a 32² procedural reflection cube (32,760 RGBA8 bytes with mips). Orbit adds one unpickable draw for the [procedural sky](../../../apps/client/gallery/rendering/stars.ts) and one 64² noise tile (21,844 RGBA8 bytes including mips). The planetary limb follows the live key. It is not a planet builder, a reflection map, an entity or a lightmap. Deck views replace the sky draw with a single shadow receiver. These are repeatable workload counts, not a mobile frame-time claim.

| Model                                                              | Preset                        | Stage | Near / mid / far triangles | Near mesh bytes | Batches |
| ------------------------------------------------------------------ | ----------------------------- | ----- | -------------------------: | --------------: | ------: |
| [Arclight cruiser](ships/cruiser/README.md)                        | Fleet standard                | orbit |    26,640 / 10,416 / 3,026 |       1,446,432 |      54 |
| [Invisible Hand](ships/invisible-hand/README.md)                   | Invisible Hand                | orbit |    42,076 / 13,603 / 4,998 |       2,297,304 |      73 |
| [Millennium Falcon](ships/millennium-falcon/README.md)             | Millennium Falcon             | orbit |    39,000 / 13,380 / 3,982 |       2,161,680 |      71 |
| [Death Star](stations/death-star/README.md)                        | Death Star                    | orbit |    38,660 / 10,508 / 3,360 |       2,100,024 |      21 |
| [Republic Gunship LAAT/i](ships/laat/README.md)                    | Republic transport            | orbit |    39,172 / 17,948 / 5,570 |       2,236,632 |      81 |
| [Munificent-class star frigate](ships/munificent/README.md)        | Munificent-class star frigate | orbit |    34,380 / 13,598 / 5,284 |       1,870,344 |      83 |
| [Imperial Star Destroyer](ships/star-destroyer/README.md)          | Imperial fleet                | orbit |    45,248 / 15,654 / 4,558 |       2,460,096 |      42 |
| [Eta-2 Jedi Starfighter](ships/eta-2-jedi-starfighter/README.md)   | Anakin Skywalker · Yellow     | deck  |     16,088 / 8,000 / 4,842 |         931,392 |      18 |
| [Vulture Droid · Droid Starfighter](ships/vulture-droid/README.md) | Invisible Hand                | deck  |      7,204 / 3,040 / 1,032 |         402,264 |      10 |
| [Naboo Royal Starship](ships/naboo-royal-starship/README.md)       | Theed · Royal hangar          | deck  |     28,624 / 9,992 / 2,480 |         584,256 |       6 |
| [Naboo N-1 Starfighter](ships/naboo-n1-starfighter/README.md)      | Naboo gold                    | orbit |    23,972 / 10,844 / 6,370 |       1,179,320 |      22 |
| [Eta-2 Jedi Starfighter](ships/eta-2-jedi-starfighter/README.md)   | Coruscant · Deployed          | orbit |     15,592 / 7,664 / 4,698 |         899,232 |      18 |
| [Naboo Royal Starship](ships/naboo-royal-starship/README.md)       | Departure                     | orbit |     27,360 / 9,512 / 2,280 |         545,232 |       5 |

The [Venator refit](ships/venator/README.md) is a separate, newer Models
projection; historic exterior-only evidence is intentionally excluded from
this table. See [the connected decks](../levels/venator/layout/README.md).

### Close inspection

These optional shots use the same near preset, materials, light rig and geometry as the corresponding overview. Only the camera changes, except for the Eta-2 boarding view which raises the canopy (preset 6). Coordinates are local metres; FOV is vertical in radians. No crop or enlargement is applied to the overview image.

| Detail                                                               | Eye              | Target        |   FOV |
| -------------------------------------------------------------------- | ---------------- | ------------- | ----: |
| [Imperial Star Destroyer](ships/star-destroyer/hd-detail.jpg)        | 305, 384, -102   | 0, 263, -510  | 0.445 |
| [Millennium Falcon](ships/millennium-falcon/hd-detail.jpg)           | 17.8, 11.2, 14.6 | 0, 1, 0       | 0.435 |
| [Eta-2 Jedi Starfighter](ships/eta-2-jedi-starfighter/hd-detail.jpg) | 0.16, 2.65, 0.46 | 0, 1.05, -0.9 |  0.74 |
| [Naboo Royal Starship](ships/naboo-royal-starship/hd-detail.jpg)     | -18, 13.3, 29    | 0, 4, -3      |  0.56 |
