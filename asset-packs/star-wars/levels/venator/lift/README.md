# Venator bridge turbolift

## HD inspection

![Lift doors framed by horizontal light strips and a call panel](../hd/venator-turbolift.jpg)

**Venator · Bridge turbolift** · LOD 0 · Original parked-pose lighting study, before the moving gate retrofit.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Venator levels](../README.md) · [Command bridge](../bridge/README.md) · [Builder contracts](../../../../AGENTS.md)

![Boarding: lower opening, cabin, far cabin doors and separate illuminated controls](lift.jpg)

**Venator · Bridge turbolift** (`venator-turbolift`) is a two-stop module with one car and two opposed stops. **Bridge service** cuts away the right wall, **Boarding** shows the intact lower entrance, and **Upper watch** parks a wider car upstairs. This is an original vertical connection for the [supplied Venator interior](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Venator-class%20Star%20Destroyer), not a canonical shaft dimension.

## Two landings, one cabin

```ts
import { buildVenatorLift } from "@scenurgy/star-wars-pack/levels/venator/lift";

const shaft = await buildVenatorLift(0, { rise: 18.75, parkedAt: "upper" });
const { lower, upper, transfer } = shaft;
```

Metres; +Y is up and +Z heads towards the bridge. The origin is the centreline at the finished lower deck. At stock width and depth (6 × 6 m), `lower` faces −Z at (0, 0, −3); `upper` faces +Z at (0, rise, +3). Both expose a [Levels](../../../../levels/plan/connection.ts) square-profile 2.4 × 2.8 m socket and matching attachment. A change in depth moves the sockets to the new half-depth. Choose the actual deck separation, not the shaft's total outside height, for `rise`. A gallery-sized example uses 12 m; the assembled layout can request a much taller shaft.

The [shaft builder](shaft.ts) leaves a supported, flush approach **inside** each socket. At the occupied stop the landing is open and its sill meets the car slab. The remote landing has a solid pair of leaves behind the sill. The far end of the car also closes. There is no second car and no physical through-route between the decks in either snapshot. `transfer.mode` is `static`; `transfer.stops` records the socket, port, occupancy and car pose for both floors. `transfer.car` identifies the cabin hierarchy and `transfer.carPose` selects its current frame. This is the immutable bind snapshot, **not** a live stop reading.

### Retained trip

```ts
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { poseLiftContacts } from "@scenurgy/star-wars-pack/levels/venator/lift";

const state = createMechanismState(shaft.mechanisms);
const floor = { path: ["lift"], id: "floor" };
state.setTarget(floor, 0, 0); // upper to lower; tick clock is 60 Hz
const contacts = shaft.contact.slice();
const posed = state.poses(90);
poseLiftContacts(shaft, posed, contacts); // reuse contacts every tick
```

The [travel manifest](travel.ts) closes the paired car and landing gates, moves the car with its fittings, and only then unseals the opposite pair. Telescoping tracks fit the actual wall pocket. A stop or reversal reuses the same phases. Addresses on the installed layout use `["shaft", "lift"]`; `poseLiftContacts(layout, posed, contacts)` uses mounted offsets. Assign one state and target buffer per occurrence; keep `contact` immutable. Update the game's spatial index after posing. Actor carrying, occupancy checks and pathfinding remain host decisions. The Gallery plays the visual stroke; it does not create a passenger or a physics world.

![Bridge service: a single cabin at the lower stop, right skin removed for inspection](cutLower.jpg)
![Upper watch: warmer light and a wider cabin parked at the top of the shorter shaft](cutUpper.jpg)

## Controls

[Limits, defaults and steps](controls.ts) and [shared material controls](../bridge/controls.ts) are checked at both programmatic and gallery entry points.

- **Shaft:** `rise` (6–220 m in centimetre steps), `width`, `depth`, `sillDepth`, `runnerWidth` and `bandPitch` set the landing interval, footprint, approach, vertical guides and ring spacing.
- **Landings:** `portalWidth`, `portalHeight` control both physical mouths and their socket profiles. `leafInset`, `lampCount`, `buttonRows` set landing recess, header bars and key rows.
- **Car:** `parkedAt` selects `lower` or `upper`, never an unsupported intermediate state. `guideRows`, `cabinHeight` and `coveWidth` control the side lenses, clear headroom and overhead light strip width.
- **Appearance:** `shellTint`, `ribTint`, `deckTint`, `panelTint`, `trimTint` set metal colours. `lampTint`, `screenTint`, `signalTint` and `glow` set distinct emissive surfaces without lighting baked into the panels. `roughness`, `polish`, `seed`, `wear` and `grainPitch` tune the [shared alloy finish](../bridge/grain.ts). The texture chart accounts for shaft height. Colours are packed unlit RGB8.
- **Inspection:** `lod` chooses only the requested detail (the first argument in code); gallery-only `cutaway` omits right-hand surfaces for inspection. It never erases contacts or changes the installed module.

## Verification

The [fabricator](../bridge/stock.ts) batches by finish while retaining separate semantic paths and optical slots for `lift.shaft`, `lift.lower`, `lift.upper`, `lift.car` and their visible features. Finer trim and keys fall away before the structural geometry. No far texture allocation. Per-module ceilings: 55,000 triangles, 12 batches, 5 MiB and 11,500 records.

| Intact Boarding preset | Triangles | Draw batches | Resident bytes | Parts | Contact faces |
| ---------------------- | --------: | -----------: | -------------: | ----: | ------------: |
| LOD0                   |     3,876 |            9 |        515,416 |   336 |           576 |
| LOD1                   |     2,676 |            9 |        237,880 |   236 |           576 |
| LOD2                   |     1,344 |            8 |         72,576 |   125 |           576 |

Builder batches before runtime partition, not a mobile benchmark. The [focused fixture](https://github.com/Fleynaro/Scenurgy/blob/7347935d9c73e65703007a0df359598fb2f3166b/tests/unit/star-wars-venator-tower.test.ts) checks optical and physical passage, solid remote landing, deck support, non-preset rise and stable parked facts across detail levels. To reproduce the screenshots use a new path for each JPEG; coordinates are eye XYZ, target XYZ and FOV in radians:

```bash
npx vitest run tests/unit/star-wars-venator-tower.test.ts tests/integration/assets/venator-lift-trip.test.ts
render() { node tools/provider-fixtures/venator-render.mjs "$1" venator-turbolift "${@:2}"; }
render /tmp/lift.jpg 2 0.36 1.64 -6.37 0 1.5 0.6 0.93
render /tmp/cutLower.jpg 0 21 14 -9 0 7.7 0 1.06
render /tmp/cutUpper.jpg 1 16 10 7 0 5.9 0 1.04
```
