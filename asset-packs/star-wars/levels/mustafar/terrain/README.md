# Mustafar · lava river

The **Terrain** card (`mustafar-lava-river`) builds the valley without loading any architecture. The connected facility places this same occurrence at the origin. Choose **Mining complex** for the base grade, **High flow** for a wider, shallow stream and short drops, or **Cooling rafts** for a deeper bed and more solidified crust. They are editable sets of the same numeric controls.

![Channel from just above the dry fork. Near mesh, HD.](channel.jpg)

![Opposite bank and tributaries from the dry shelf. Near mesh, Ultra HD.](bank.jpg)

![High flow: solid tongue dividing the current above the falls. Near mesh, HD.](fork.jpg)

![Cooling rafts: higher escarpment, altered seed and surface, Medium mesh, HD.](graded.jpg)

## Source cues, not map data

- [Lucasfilm: Mustafar](https://www.starwars.com/databank/mustafar) establishes the volcanic setting. [ILM's miniature work](https://www.starwars.com/video/ten-gallons-of-buildings) and [Todd Vaziri's production discussion](https://www.vfxhq.com/tvaziri/ep3_interview.html) inform the proportions of the lava field, darker cooling fragments and ridge-to-river contrast.
- The [DK _Complete Locations_ illustrated spread, pp. 118–119](https://dk.com/cdn/shop/files/getfile_351339f7-3fd7-4d50-9003-0bbdd86088d5.jpg?v=1761394362&width=3840) shows the facility on the bank rather than in a flat lava lake, a collector over the current, falls, broken strata and narrow lateral cascades.
- [Richard Chasemore’s licensed mine paintings](https://richardchasemore.artstation.com/projects/r4AwO) separate the collection arm from the administrative platform. The ground cuts support different working elevations rather than forcing a single pad on a flat bank. [Aaron McBride’s lighting and terrain studies, SIGGRAPH 2005, printed p. 242](https://history.siggraph.org/wp-content/uploads/2022/04/2005-Art-and-Animation-Catalog-reduced.pdf#page=243) show glowing lateral drains against dark relief. Those are **pre-production concepts**, not measured final shots.
- The [Movie Battles II project image](https://www.moviebattles.org/img/mustafar2.jpg) provides a separate visual reference for the dark terraces, steep opposing bank and elevated walking route over the river. See [MBII release notes](https://community.moviebattles.org/threads/moviebattles-ii-v1-6-released.7447/) for map context.

This is an original, finite, parameterized terrain surface. Dimensions, camera poses, shoreline stations, count and placement of the tributaries and the level-access shelf are design choices for the module grid, **not** surveyed film coordinates or a game map export. No external terrain meshes or texture files are loaded.

## Assembly and probes

```ts
import { bankSocket, buildTerrain } from "@scenurgy/star-wars-pack/levels/mustafar/terrain";

const valley = await buildTerrain(1, { lavaDrop: 9.5, width: 40, rockSeed: 314 }, "hd");
// Pass valley to LevelAssembly.append with an identity pose. Use bankSocket
// as its local passage. Keep valley.hazard out of the walk-support mesh.
```

Coordinates are metres, right-handed, +Y up, +Z downstream. The lot spans X −90…90 and Z −120…120. The facility floor is Y=0. The collector extends east into a widened cove with the wet edge at X≥60. Two construction clearances lie below Y=−2.5: the west apron X=−25…0, Z=−100…40, and the extraction bench X=42…74, Z=−60…55. The latter spans both dry and molten ground; piers still need independent support, not a fictitious floor. The western shelf is real coplanar rock at Y=−2, X=1…9, Z=48…60. `bankSocket` is at (6,−2,48), faces −Z and accepts a 3.2 m wide, 3 m high square passage. A bridge arriving toward +Z can dock without a step.

- [Profile](profile.ts) generates ordered X knots at each Z station. A raised headwall feeds a channel, three tributaries descend the far wall, two shorter drains dissect the near slope away from the landing, and a basalt tongue divides the current downstream from Z=64. The two streams fall between Z=96 and 100. All changes in substance share border vertices; no hidden lava plane crosses the dry shelf.
- [Mesh](mesh.ts) traverses the section rings with upward winding. It emits one addressed part per named landform/occurrence under `gorge`, including separate tributaries, shores, escarpments, divide and left/right cascades. Rock normals are rounded across gentle shared creases without welding the lava rim, shaded terrace or hard grade breaks. Range ownership survives material batching and remains stable across all three LODs. Lava and dry stock have distinct semantic substances.
- [Construction](index.ts) exposes the same fixed 2 m physical survey for every visual LOD. `contact` is an unindexed XYZ triangle soup of solid rock; `hazard` is a separate, non-solid wet survey, **not** a second floor or a damage callback. The basalt is immovable ground, not a debris body. The whole card is a surface, not a closed destructible volume. The only designated walkable endpoint is the landing; render and collision silhouettes can differ off the route.
- [Material](material.ts) uses one periodic, domain-warped current field. Albedo is RGB, alpha is a linear emission mask (not translucency). The longitudinal chart accounts for descent; the lateral currents have a second orientation on the same pixel backing. The dry tongue has a continuous cross-stream chart over the lip so it never folds over at the channel axis. A second, independent rock chart supplies layered mineral veins and granular fractures to dry ash and basalt without recoloring the lava; the remaining quenched slag uses metric stock detail where derivatives are supported. The shared outdoor stage provides two bounded point lights and a sky, all switchable independently of the mesh. No incident lighting or shadows are stored in the tile. This is a static surface, not animated or simulated fluid.

## Parameters

| Public name   | Range; default       | Effect                                                                    |
| ------------- | -------------------- | ------------------------------------------------------------------------- |
| `lavaDrop`    | 6…24 m; 11           | Bed depth below the facility deck, before the falls.                      |
| `width`       | 34…44 m; 39          | Nominal width before local collector clearance and erosion.               |
| `meander`     | 0…1; 0.86            | Longitudinal course bends.                                                |
| `falls`       | 12…38 m; 29          | Additional descent below the downstream lip.                              |
| `turbulence`  | 0…1; 0.72            | Short vertical wave displacement, not a time rate.                        |
| `relief`      | 0.6…1.6; 1           | Scales ridge and headwall relief.                                         |
| `erosion`     | 0…1; 0.68            | Scours the banks and breaks up the cliff silhouette.                      |
| `veinPitch`   | 1…12 m; 5            | Physical repeat width of mineral veins. Has no cost in Eco.               |
| `rockSeed`    | integer 1…65535; 410 | Stable, spatially keyed rock and current detail.                          |
| `basaltColor` | packed sRGB; #796459 | Base tint for basalt, ash and darker slag.                                |
| `flowHeat`    | 0…1; 0.82            | Pixel incandescence and practical light intensity. Zero disables both.    |
| `crust`       | 0.04…0.72; 0.35      | Fractional cooling bias, not a walkability switch.                        |
| `pitch`       | 12…72 m; 36          | Physical width per flow-chart tile, independent of pixel budget.          |
| `visibility`  | 50…450 m; 220        | Atmospheric attenuation distance in the standalone stage.                 |
| `lod`         | 0, 1, 2; 1           | Optical section step: 1, 2 or 4 m. First argument to `buildTerrain` wins. |

## Camera and cost evidence

[Capture manifest](views.json) uses one production Babylon landscape stage. Default camera (21,10,72) targets (36,−5,−7), vertical FOV 0.91 rad, sky phase 0.648 and rig intensity 1.1. Additional camera poses and presets are explicit. Reproduce from the repository root:

```sh
npx vitest run tests/integration/assets/mustafar-terrain.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs .review-mustafar-river asset-packs/star-wars/levels/mustafar/terrain/views.json
```

Chromium/SwiftShader, 1280×720. The cost below is for the **standalone** terrain. Five geometry draws; one extra context draw for the sky. Source bytes count vertex, normal, index and UV streams plus the unique RGBA8 backings. The map column includes runtime mip levels and is **not** added a second time to the source column. The separate fixed survey is 6,124 solid + 1,556 non-solid triangles (276,480 bytes together).

| Quality / LOD | Triangles | Source bytes | Current + rock | Map bytes incl. mips | Probe bytes | Shadow side |
| ------------- | --------: | -----------: | -------------: | -------------------: | ----------: | ----------: |
| eco / 0       |     15360 |      1289152 |     64² + none |                21844 |           0 |         512 |
| standard / 0  |     15360 |      1598336 |     128² + 64² |               109224 |       32760 |        1024 |
| hd / 0        |     15360 |      2630528 |    512² + 128² |              1485480 |       32760 |        2048 |
| hd / 1        |      7680 |      1872320 |    512² + 128² |              1485480 |       32760 |        2048 |
| hd / 2        |      3840 |      1493216 |    512² + 128² |              1485480 |       32760 |        2048 |
| ultra / 0     |     15360 |      5972864 |   1024² + 256² |              5941928 |       32760 |        2048 |

Eco retains only the low-resolution current chart and plain basalt. Standard adds a mineral chart and procedural slag pigment. HD adds 128/256-cell current filaments, 64-cell ash deposits and stock relief; Ultra HD adds 512-cell grain, 128-cell deposits and the fine stock shader. No tier upscales a preceding one.

No frame-time or mobile-GPU claim. Different renderers may decline optional derivatives, anisotropy, probes or shadows. The source map is selected before rendering; changing the quality never changes passages or mesh LOD. Comparison frames use identical camera/seed/geometry except for the stated variable. Focused tests check SDK admission, wet/dry separation, optical part attribution, reserved clearances, consistent oriented joins, replay after pixel-buffer transfer, all quality tiers and held-out geological extremes.
