# Jedi Temple · Coruscant

## HD inspection

The first view is from inside the connected Temple, not an isolated hall. Open the module guides below for the Archives, towers, hangar, annex, stairs and fittings.

![Processional aisle in the connected Temple, looking through a joined threshold](hd/jedi-temple-assembly.jpg)

**Jedi Temple · Connected interior** · LOD 1 · 283,568 triangles · 492 draw calls in this view.

The [22-view capture plan](hd-review.json) selects **HD + context** in the Babylon Models viewer. Geometry LOD stays independent: the assembly uses LOD 1 and individual cards use LOD 0. The camera and the two local lights come from the shared inspection rig. These are 1536 × 864 Chromium captures, not light maps or mobile performance measurements.

From the repository root, choose a new output directory. Inspect the resulting images before replacing the reviewed files in `hd/`.

```sh
node tools/provider-fixtures/asset-review.mjs .review-jedi-temple asset-packs/star-wars/levels/jedi-temple/hd-review.json
```

<!-- End of HD inspection -->

[Star Wars levels](../README.md) · [Standard Levels](../../../levels/README.md) · [Original reference folders](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple)

The original nine model builders are independent: the Jedi Archives, a skylight hall and a processional hall; the High Council Chamber and Star Map Rotunda; the Window Gallery, Processional Stair, Gilded Arcade and Lantern Passage. The [Star Wars Databank](https://www.starwars.com/databank/jedi-temple) identifies Coruscant's Jedi Temple. Architecture without a confirmed official room name uses a descriptive model name. The reference images inform the defaults; they are not baked textures and their room placement is not assumed.

Open **Model library → Star Wars → Levels** to edit each module. The original families and the Council lift are exported as independent TypeScript entry points:

| Entry point                                             | Family                                                                                                                                                                                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@scenurgy/star-wars-pack/levels/jedi-temple/halls`     | [Archives](halls/archives/README.md), [Skylight Hall](halls/skylight/README.md) and [Processional Hall](halls/processional/README.md)                                                                                             |
| `@scenurgy/star-wars-pack/levels/jedi-temple/towers`    | [High Council Chamber](towers/council/README.md) and [Star Map Rotunda](towers/rotunda/README.md)                                                                                                                                 |
| `@scenurgy/star-wars-pack/levels/jedi-temple/corridors` | [Window Gallery](corridors/window-gallery/README.md), [Processional Stair](corridors/processional-stair/README.md), [Gilded Arcade](corridors/gilded-arcade/README.md) and [Lantern Passage](corridors/lantern-passage/README.md) |
| `@scenurgy/star-wars-pack/levels/jedi-temple/lift`      | [Council lift](lift/README.md): two landings, separate cabin and shaft, editable static parking pose.                                                                                                                             |

The [additional screenshots](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5) add independent annex rooms, two corridor families and a hangar. The [annex](annex/README.md) includes the Archives Stack Hall, Beacon Room, Briefing Room, Laboratory, Terminal Colonnade and Blue-Runner Colonnade. Both colonnades have optional left/right quarter-turns, not just rotated straight modules. The [hangar](hangar/README.md) can be assembled without aircraft, or with instances of the existing LAAT/i, and has separately editable fixtures.

The [official episode gallery](https://www.starwars.com/series/clone-wars/voices-episode-gallery) confirms the name Jedi Temple hangar. The shape and paired parked aircraft are from the supplied classic **Movie Battles II** references, not an asserted recreation of that episode. Beacon Room, Briefing Room and Laboratory are the labels on the [mod author's annotated map](https://www.moddb.com/mods/movie-battles-ii/news/jedi-temple-and-cloud-city-updates). Its revised layout is not a map of the classic hangar. The Archives Stack Hall is not the separately named Jedi Holocron Vault.

## Seam contract

Coordinates are right-handed local metres, +Y up. The shared primary native socket is a **2.4 m clear span × 2.8 m clear height** rectangular opening (Levels profile `square`) with its finished-floor centre at local Y=0. Its yaw is an outward bearing from +X toward +Z. Align a neighbour by rotating its outward frame to face the first, then translating the floor centres to one point. Any raised stair mouth advertises its actual height; the caller should align the upper landing or interpose a standard sloped/stair passage rather than flatten a corridor.

A different clear section requires a real Levels transition with matching values at each end. The [shared connection helpers](../../../levels/plan/connection.ts) check dimensions, point, profile and bearing, and publish the SDK's required `levels:Passage` attachment. A module's decoration, render LOD or preview cutaway is not permission to cap a required passage or change physical contact. The [cross-pack integration test](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-connections.test.ts) couples built modules to a standard corridor and checks the optical and collision opening separately. Independently verified connections do not imply arbitrary placements are collision-free.

The optional sky is a presentation-only draw from the [shared preview stock](../shared/preview-sky.ts). It adds no physical geometry, optical surface or layout dependency.

The [connected interior builder](assembly/README.md) arranges these same modules into a multi-level Temple based on the supplied plan. It uses the static lift on the Council route by default; the other stairs are unchanged. It adds no exterior building or persistent World example. The individual builders remain independently editable.
