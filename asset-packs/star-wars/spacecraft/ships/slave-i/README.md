# Slave I · Firespray-31

![Pursuit, upright in orbit, forward quarter](hd.jpg)

In **Models → Star Wars → Vehicles → Slave I · Firespray-31**, choose **Boarding · Ramp down** to explore inside. **Pursuit** turns the hull upright, **Kamino · Refit** lengthens the spine and changes the lacquer, **Port · Inspection** unloads the hold, and **Courier** omits the interior. These are editable initial values, not five construction branches. The name follows the [Star Wars Databank](https://www.starwars.com/databank/boba-fetts-starship); the working dimensions and internal arrangement are design choices informed by the supplied reference views, not canonical plans.

## From apron to pilot station

![Parked on the broad skirt, with the low entrance below the nose](parked.jpg)

The [airframe](shell.ts) is drawn on its landing base. The red skirt separates into two returns below the green prow. They frame a fixed incline and a 2.60 m tall boarding opening, not a door painted on the nose. Four telescoping leaves close the threshold; the apron remains in place when shut. Leave `interior` enabled and set `gear: true, door: 100` to board.

![The approach to the recessed opening](ramp.jpg)

The [hold](interior.ts) occupies the wide, low part of the hull. Its floor starts at the top of the ramp, 1.42 m above the landing plane. The 8.86 × 4.23 m floor plate supports a grated centre aisle, a service bench with modular drawers and wall cabinets, and up to three restrained freight pallets. Equipment runs follow the arched overhead supports. The end of the hold is reserved for vertical circulation, even when loaded.

![Looking in from the boarding sill](ingress.jpg)
![Reverse angle from the foot of the ladder, looking towards the ramp](hold.jpg)

The yellow ladder rises 2.74 m through a 2 m diameter transfer well. The upper plate is made of an annular return and four adjoining slabs, leaving a real hole in the mesh. The collision returns form a conservative 1.39 m square opening inside the circle. Climb through the centre, turn clear of the hand grips and take the starboard aisle to the pilot station. The bearing is split on this side so the doorway is not blocked by a full-width axle.

![Ladder and recessed service junction](well.jpg)
![Through the transfer well, looking up under the visor](transfer.jpg)
![Looking forward from the landing beside the well](cabin.jpg)

The [pilot station](cockpit.ts) has a counter-rotating footplate, adjustable upholstered seat, twin hand controls and instrument panel. In flight the airframe turns a quarter turn about X and the pilot frame compensates. The pilot still sits upright, now looking through the actual transmissive front pane. The hold and its ladder stay hull-fixed: the **boarding route is for parking**, not for walking in flight. Both poses are static. There is no animation, character controller, dynamic physics or automated boarding.

![Flight deck with primary gauges and seat](cockpit.jpg)
![From the eye point, camera pitched down over the instruments](pilot.jpg)
![Aft view in flight, with the broad and twin circular outlets](rear.jpg)
![Alternate finish, changed wear and longer nose](refit.jpg)

## Director controls

The [field declarations](parameters.ts) give the defaults and slider increments for all 41 controls. The Models card adds the independent `lod` selector. Dimensions are metres. Colours are packed sRGB integers (0–0xFFFFFF). All counts must be integral.

| Area                   | Parameters                                                                                                                                                                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configuration          | `gear` chooses landed or upright; `interior` enables both decks and their furnishings, contacts and ports; `door` 0–100% sets the opening in either attitude. With the interior off, a recessed blind panel closes the cavity even when the outer door is open.      |
| Hull                   | `stem` 7–9.9 beyond the sill, `noseWidth` 1.05–1.76, `beam` 9.8–11.6, `rimHeight` 0.15–0.30, `shoulder` 2.45–2.7. `panels` enables service covers, seams and primer chips; `tips` toggles the paired nose fixtures.                                                  |
| Stabilizers and drives | `span` 19.5–22.6, `wingDrop` 0.86–1.37 landed tip height, `wingChord` 85–107%, `louvers` 2–9 per foil, `ribs` 4–14 bearing vents, `nozzle` radius 0.78–0.97, `exhaust` 0–100% emission.                                                                              |
| Access and storage     | `width` 1.92–2.44, `run` 5.45–6.75, `treads` 10–35 grip strips; `rails` toggles guide lamps. `lockers` 2–6, `cargo` 0–3 pallets, `ladderWidth` 0.68–0.92, `lights` 0–100% utility emission.                                                                          |
| Cockpit                | `hoodWidth` 82–118% scales the glazed arc; `opacity` 10–93%; `seatSlide` −0.12…0.09, `backrest` 1–13°, `screens` 2–5 per side, `instruments` 0–100% indicator emission.                                                                                              |
| Finish                 | `sage`, `scarlet`, `ivory`, `sand`, `gold`, `seatColor`, `glassColor`, `glowColor`; `wear` 0–100% controls both the procedural finish and exposed primer; `polish` 0–100% adjusts surface gloss. No lighting, reflections or shadows are painted into the materials. |

## Host contract

```ts
import {
  decodeFiresprayParameters,
  firesprayConstruction,
  firesprayAnchors,
} from "@scenurgy/star-wars-pack/spacecraft/slave-i";

const p = decodeFiresprayParameters({ gear: true, door: 100, cargo: 3 });
const construction = firesprayConstruction(p);
const { deck, foot, threshold, hold, ladder, upper, seat, eye } = firesprayAnchors(p);
```

In the landed frame +Y is up, +Z runs outwards along the apron. In flight a point becomes `[x, 4.35 + stem - z, y - 4]`. The helper returns ship-space mounts; the SDK stores part-relative poses. The landing datum and apron foot exist only on the ground. The threshold is always present; hold, ladder, upper landing, seat and eye are present only with an interior. A locator does not grant permission to enter. Surface ranges retain semantic ownership, appearance, substance and optical behavior within material batches; collision uses separate kinematic proxies.

The [provider](builder.ts) is installed through `linkFirespray(pin)` with the opt-in `firesprayInspectionManifest()`. This adds a Models/SDK asset without changing installed World locks, existing save identities or the generation pipeline. Changing rendering quality never changes the recipe.

## Budgets and evidence

| Pursuit, same camera | Triangles | Mesh bytes | Subject draws | Triangle ceiling |
| -------------------- | --------: | ---------: | ------------: | ---------------: |
| Near                 |    21,396 |  1,279,848 |            14 |           26,000 |
| Mid                  |    12,502 |    745,908 |            14 |           15,000 |
| Far                  |     2,712 |    160,656 |            10 |            4,900 |

Mid reduces tessellation and trim. Far skips fabrication of both decks and their contents, retaining the applicable attachment and contact data. At each detail level the inspection card uses the same physical shape as its SDK provider. Orbit adds one sky draw; deck uses a receiver. The counts exclude lighting and shadow passes and are not hardware timings.

![Mid detail, same camera as the lead frame](mid.jpg)
![Far detail, no cabin or hold triangles](far.jpg)

The [integration tests](../../../../../tests/integration/assets/slave-i.test.ts) exercise all five presets at all three detail levels and 108 additional assignments. They check replay, cancellation, resource limits, desk and cargo clearance, the actual open aperture and closed physical and optical barriers. A 1.78 m tall, 0.56 m diameter capsule is sampled against the contact boxes with 4 cm of sole clearance for trim. Indexed geometry is checked independently, including the pilot sight line and the support surface under the seat in both poses. These checks do not simulate a climbing actor.

All images are native 1536 × 864 Babylon/Chromium HD renders with Scene enabled. Interior views use the intact ship without clipping away its hull. [Camera plan](hd-review.json) and [quality comparison](quality-review.json) use zero-based presets. Reproduce from the repository root in a fresh output directory:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs /tmp/firespray-hd asset-packs/star-wars/spacecraft/ships/slave-i/hd-review.json
npx vitest run tests/integration/assets/slave-i.test.ts tests/integration/assets/gallery-render-evidence.test.ts
```
