# Death Star

![Death Star · Death Star · Babylon HD, orbit](hd.jpg)

The circular depression breaks the regular panel rings. Watch the inner edge as you change the lighting; the equatorial trench should remain visible in silhouette.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Editable presets](gallery.ts) · [Worker provider](builder.ts) · [Geometry checks](../../../../../tests/integration/assets/death-star.test.ts)

![Complete sphere, unfinished decks and raised dish in the Babylon.js model library](variants.jpg)

## Inspect the station

Run `npm run dev` and open `/models.html?model=star-wars%2Fdeath-star`. Alternatively, choose **Model library → Star Wars → Death Star**. Try **Front** for the armoured sphere and **Right** for the carriage profile. Orbit from the front towards the right to see the dish and the open edge together.

| Preset        | Incompleteness | Dish height | What to look for                                                           |
| ------------- | -------------: | ----------: | -------------------------------------------------------------------------- |
| Death Star    |             0% |          0% | Continuous illuminated panels around a recessed dish and equatorial trench |
| Death Star II |            88% |          0% | Interrupted plating, a deep lower construction bay and exposed decks       |
| Raised dish   |             0% |         85% | Concave bowl and rim raised on a ribbed drum above the fixed seat          |

All three use seed 1729 and a 160 km diameter. The proportions are modelling choices based on the supplied references. Change either slider on any preset. For example, setting **Incompleteness** to 53 on **Raised dish** leaves the carriage at 85%. [Six views of each hull](views.jpg) · [Mixed controls at three detail levels](levels.jpg)

## Assignments

The worker accepts a sparse object such as `{"incompleteness":37,"dishHeight":62,"diameter":132743}`. The [codec](parameters.ts) fills omitted assignments, rejects incompatible designs and unknown fields, and preserves explicit zero and false. The editor supplies the seed and LOD separately.

| Key              | Accepted values             | Default | Meaning                                                                                                                                                      |
| ---------------- | --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `diameter`       | 80,000–240,000 whole metres | 160,000 | Diameter across the intact poles                                                                                                                             |
| `incompleteness` | 0–100 whole percent         | 0       | Progress along an authored cut profile. 100 exposes the deepest sector and leaves the rest of the station standing. The value does not measure missing mass. |
| `dishHeight`     | 0–100 whole percent         | 0       | Fraction of the carriage travel. Travel in metres equals `0.08 × diameter × dishHeight / 100`. At the default diameter each step moves the dish 128 m.       |
| `runningLights`  | boolean                     | true    | Switches windows and beacons between emissive and unpowered glass without changing triangle buffers                                                          |

## Geometry and scope

- The [shell](hull.ts) consists of latitude courses with smooth radial normals. The seed determines the lights and maintenance panels by address, independently of the number of preceding panels. Clipping the skin against the inclined seat leaves the bowl open. The [dish](dish.ts) uses a fixed skirt and well, an extensible drum and a translating concave profile. Its moving geometry stays together at all three detail levels.
- The [cut profile](courses.ts) removes a growing arc on each course. At a fixed seed and LOD, increasing the cut can only remove more hull panels. The edge advances in whole panels and can pause between successive slider values. The [framework](framework.ts) closes changes in the cut with stepped decks, staggered ribs and torn outer strips. The [equatorial trench](trench.ts) retains both lips and its dock datum. The shell, trench, dish and exposed framework have distinct inspection identities.
- The [construction](construction.ts) carries a kinematic exterior and coarse contacts. The backing stops short of the bowl and the dish contacts move with it. The proxies approximate the envelope. Individual beam collisions, navigable interiors, precision docking, damage and animation are outside this exterior model. Slider edits rebuild the selected representation.
- The [catalog](../../../worker-assets.ts) scopes `star-wars:death-star` to design `star-wars:death-star-v1` and type `star-wars:BattleStation`. Open the `star-wars:deathStarStation` provider under the `star-wars:galaxy` setting. A station request and a cruiser request use separate offers. The host owns World identity and placement.

## Verification and extension

Run `npm run test:builder -- --provider death-star` for the five registered cases. They measure indexed geometry, test resource refusals and check deterministic reconstruction in a second worker registry. Run `npm run test:browser -- death-star.spec.ts` to export fixed cameras, switch presets and inspect the mixed configuration. [Browser test](../../../../../tests/browser/death-star.spec.ts) · [Catalog and retained editions](../../../../../tests/integration/assets/arclight-catalog.test.ts)

The production path uses the same pack registry, sealed recipe and two-pass mesh writer for a complete sphere and an unfinished station with a raised dish. A wrong-class design fails before geometry work. Another compatible station can advertise its own offer under the same type via a pinned manifest and worker link. The solver and gallery contain no branches for these presets. This supplies pack-level evidence for GD02. General scene generation and the other goal-driven gates remain separate.
