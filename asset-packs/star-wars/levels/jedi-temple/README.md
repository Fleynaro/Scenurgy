# Jedi Temple · Coruscant

[Star Wars levels](../README.md) · [Standard Levels](../../../levels/README.md) · [Original reference folders](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple)

These nine model builders are independent: the Jedi Archives, a skylight hall and a processional hall; the High Council Chamber and Star Map Rotunda; the Window Gallery, Processional Stair, Gilded Arcade and Lantern Passage. The [Star Wars Databank](https://www.starwars.com/databank/jedi-temple) identifies Coruscant's Jedi Temple. Architecture without a confirmed official room name uses a descriptive model name. The reference images inform the defaults; they are not baked textures and their room placement is not assumed.

Open **Model library → Star Wars → Levels** to edit each module. The three families are also exported as independent TypeScript entry points:

| Entry point | Family |
| --- | --- |
| `@scenurgy/star-wars-pack/levels/jedi-temple/halls` | [Archives](halls/archives/README.md), [Skylight Hall](halls/skylight/README.md) and [Processional Hall](halls/processional/README.md) |
| `@scenurgy/star-wars-pack/levels/jedi-temple/towers` | [High Council Chamber](towers/council/README.md) and [Star Map Rotunda](towers/rotunda/README.md) |
| `@scenurgy/star-wars-pack/levels/jedi-temple/corridors` | [Window Gallery](corridors/window-gallery/README.md), [Processional Stair](corridors/processional-stair/README.md), [Gilded Arcade](corridors/gilded-arcade/README.md) and [Lantern Passage](corridors/lantern-passage/README.md) |

## Seam contract

Coordinates are right-handed local metres, +Y up. The shared primary native socket is a **2.4 m clear span × 2.8 m clear height** rectangular opening (Levels profile `square`) with its finished-floor centre at local Y=0. Its yaw is an outward bearing from +X toward +Z. Align a neighbour by rotating its outward frame to face the first, then translating the floor centres to one point. Any raised stair mouth advertises its actual height; the caller should align the upper landing or interpose a standard sloped/stair passage rather than flatten a corridor.

A different clear section requires a real Levels transition with matching values at each end. The [shared connection helpers](../../../levels/plan/connection.ts) check dimensions, point, profile and bearing, and publish the SDK's required `levels:Passage` attachment. A module's decoration, render LOD or preview cutaway is not permission to cap a required passage or change physical contact. The [cross-pack integration test](../../../../tests/integration/assets/jedi-temple-connections.test.ts) couples built modules to a standard corridor and checks the optical and collision opening separately. Independently verified connections do not imply arbitrary placements are collision-free.

The optional sky is a presentation-only draw from the [shared preview stock](../shared/preview-sky.ts). It adds no physical geometry, optical surface or layout dependency.

There is deliberately no aggregate temple builder, prescribed room arrangement, exterior building, or persistent World example in this change.
