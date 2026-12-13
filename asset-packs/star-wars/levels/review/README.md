# Theed Palace and the Invisible Hand: HD gallery

[Levels](../README.md) · [Camera recipes](../review.json) · [Run again](../../../../tools/provider-fixtures/asset-review.mjs)

These 52 views show 49 registered Models cards. The palace interiors card has four rooms. Each subject comes from the actual builder, including its selected geometry LOD. The same inspection context is available in Models. The fixed shots below often use a closer camera to show surface detail. Open a frame at full size to inspect it.

## How to inspect a change

From the repository root, with project dependencies and Playwright Chromium installed, render into a **new** directory:

```sh
node tools/provider-fixtures/asset-review.mjs level-review-output asset-packs/star-wars/levels/review.json
```

The plan records the zero-based preset, editor overrides and, where supplied, seven camera numbers: eye XYZ, target XYZ in metres and vertical field of view in radians. Omit the camera to inspect the card’s own opening view. To compare Standard with HD, copy the same frame twice, change only `quality` and use two unique `.png` names. Check the source stills at 1:1 before updating any README. The CLI writes a review report, not a release verdict. It does not replace the checked-in pictures.

- For a grazing marble test, use `theed-palace-interiors`, preset 1, `cutaway: false`, camera `[-3.42, 1.14, -7, -4.5, 1.42, 1, 0.85]`. Inspect fine calcite on the nearest pier and the continuity of the wall over the next bay.
- For brushed metal, use `invisible-hand-transfer-corridor`, preset 0 with no overrides, camera `[-1.07, 1.61, -1.53, -1.6, 1.51, -6.5, 0.84]`. Look at the nearest panel as well as the distant scuffs. The unattached socket is intentionally open; compare [an installed passage](hand-observation-route.jpg).

## Lighting and material cost

The [interior rig](../shared/interior-stage.ts) places at most two local inspection lights from the physical envelope. The continuous [corridor view](../invisible-hand/transfer-corridors/study.ts) follows the solved entrance yaw, bend and rise. A peeled inspection model instead keeps the fitted outer view. A floor, sky or light in this context does not enter the builder’s collision, vision, save or World data. Turn context off for a neutral material check.

[Metric charts](../shared/metric-uv.ts) keep repeating stock in metres. They do not normalize UVs to the room bounds or encode incident light, shadow or reflections. The two dominant marble sheets now use 512² distinct samples over 5.12 m instead of four duplicate quadrants; smaller trims use 256². Six near-LOD sheets still fit in 3 MiB of RGBA8 before mipmaps. Passage metal uses one 256² swatch over 2.56 m; the main flight deck uses one 512² swatch over 6.4 m. HD adds filtered fine grain to opted-in finishes. Geometry LOD, receiver context and shader quality are independent controls.

In the matched grazing views, Standard and HD both submitted 44,798 triangles, 60 draws and 4,194,296 mipmapped pigment bytes for the hall; the passage used 11,694 triangles, 16 draws and 349,524 bytes. The more expensive filter and shadow settings can still cost GPU time. Neither pair is a frame-rate test.

For automated checks see [the corridor, flight deck and seam probes](../../../../tests/unit/star-wars-level-render.test.ts) and [the palace material budget](../../../../tests/integration/assets/theed-palace-material.test.ts). A larger room changes the number of physical repeats rather than stretching a single panel to cover the wall. An open socket must remain open; a fitted display floor is not a replacement for a missing child room.

## Reading the measurements

Native Babylon.js WebGL2, Chromium with SwiftShader, 1536 × 864, device scale 1, studio intensity 1, context on, grid off. These are local inspection captures, not approved release baselines or hardware/mobile performance measurements. JPEG compression, drivers and later renderer revisions can change pixels.

Triangles count card indices before view culling. Draws are renderer-reported calls for the recorded pose, **not** the number of authored mesh batches. Mip KiB rounds up the measured resident pigment maps and excludes render targets, shadows, the environment probe and the sky. The shadow edge describes the active target, not a count of active casters. Large joined layouts are inspection views, not a recommendation to keep an entire level at near LOD during play.

## Theed Palace

| Frame                                                                             | Builder notes                                                                 | Triangles | Draws | Maps | Mip KiB | Local lights | Shadow edge |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------: | ----: | ---: | ------: | -----------: | ----------: |
| [Boarding stair and upper landing](theed-boarding-stair.jpg)                      | [theed-boarding-stair](../naboo/theed-palace/hangar/boarding-stair/README.md) |     1,068 |     6 |    0 |       0 |            0 |        2048 |
| [Docking alcove from the flight deck](theed-docking-alcove.jpg)                   | [theed-docking-alcove](../naboo/theed-palace/hangar/docking-alcove/README.md) |     3,744 |    11 |    0 |       0 |            0 |        2048 |
| [Foyer, marble piers and paired stair flights](theed-foyer.jpg)                   | [theed-palace-interiors](../naboo/theed-palace/interiors/README.md)           |    41,870 |    66 |    6 |   4,096 |            2 |        2048 |
| [Northern Hall in daylight](theed-northern-hall.jpg)                              | [theed-palace-interiors](../naboo/theed-palace/interiors/README.md)           |    44,798 |    84 |    6 |   4,096 |            2 |        2048 |
| [Window bay and sunburst transom](theed-palace-bay.jpg)                           | [theed-palace-bay](../naboo/theed-palace/interiors/bays/README.md)            |     1,086 |     8 |    5 |   3,755 |            0 |        2048 |
| [Column, drum and capital](theed-palace-column.jpg)                               | [theed-palace-column](../naboo/theed-palace/interiors/colonnade/README.md)    |       380 |     5 |    3 |   2,048 |            0 |        2048 |
| [Royal flight hall, flight-deck doors and landing stair](theed-palace-hangar.jpg) | [theed-palace-hangar](../naboo/theed-palace/hangar/README.md)                 |   175,880 |    94 |    1 |     342 |            2 |        2048 |
| [Paired flights and landing](theed-palace-stairs.jpg)                             | [theed-palace-stairs](../naboo/theed-palace/interiors/stairs/README.md)       |    10,800 |    13 |    3 |   2,048 |            0 |        2048 |
| [From the approach through the main foyer](theed-palace.jpg)                      | [theed-palace](../naboo/theed-palace/README.md)                               |   467,514 |   381 |   15 |  11,264 |            2 |        2048 |
| [Plasma gallery from the upper ring](theed-power-core.jpg)                        | [theed-power-core](../naboo/theed-palace/power-core/README.md)                |    92,052 |   142 |    0 |       0 |            2 |        2048 |
| [Service track and deck seams](theed-service-deck.jpg)                            | [theed-service-deck](../naboo/theed-palace/hangar/service-deck/README.md)     |       218 |     9 |    0 |       0 |            0 |        2048 |
| [Throne room from the side aisle](theed-throne-room.jpg)                          | [theed-palace-interiors](../naboo/theed-palace/interiors/README.md)           |    45,182 |    69 |    6 |   4,096 |            2 |        2048 |
| [Federation wing, stone lining and recessed exits](theed-trade-wing.jpg)          | [theed-palace-interiors](../naboo/theed-palace/interiors/README.md)           |    23,606 |    56 |    6 |   4,096 |            2 |        2048 |
| [Single vaulted hangar bay](theed-vault-bay.jpg)                                  | [theed-vault-bay](../naboo/theed-palace/hangar/vault-bay/README.md)           |     4,380 |    20 |    1 |     342 |            0 |        2048 |

## Invisible Hand

| Frame                                                                                  | Builder notes                                                                                    | Triangles | Draws | Maps | Mip KiB | Local lights | Shadow edge |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------: | ----: | ---: | ------: | -----------: | ----------: |
| [Upper threshold and panelling](hand-aft-bulkhead.jpg)                                 | [invisible-hand-aft-bulkhead](../invisible-hand/generals-quarters/bulkhead/README.md)            |     3,010 |    10 |    0 |       0 |            0 |        2048 |
| [Bridge transfer bulkhead](hand-bridge-shell-bulkhead.jpg)                             | [invisible-hand-bridge-shell-bulkhead](../invisible-hand/command-bridge/bulkhead/README.md)      |     1,274 |     8 |    1 |      86 |            0 |        2048 |
| [Panoramic visor, posts and glazing](hand-bridge-shell-visor.jpg)                      | [invisible-hand-bridge-shell-visor](../invisible-hand/command-bridge/visor/README.md)            |     4,752 |     8 |    2 |   2,816 |            0 |         off |
| [Bridge shell looking aft](hand-bridge-shell.jpg)                                      | [invisible-hand-bridge-shell](../invisible-hand/command-bridge/README.md)                        |     8,828 |    13 |    2 |   2,816 |            2 |         off |
| [Broadside gallery from inside the main aisle](hand-broadside-gun-deck.jpg)            | [invisible-hand-broadside-gun-deck](../invisible-hand/broadside-gun-deck/README.md)              |   164,578 |   212 |    3 |   3,414 |            2 |         off |
| [Splayed window opening](hand-broadside-window.jpg)                                    | [invisible-hand-broadside-window](../invisible-hand/broadside-gun-deck/README.md)                |       924 |    10 |    1 |     342 |            0 |        2048 |
| [Forward bridge, assembled crew stations and raised deck](hand-command-bridge.jpg)     | [invisible-hand-command-bridge](../invisible-hand/command-bridge/scene/README.md)                |    32,160 |   170 |    2 |   2,816 |            2 |         off |
| [Unfitted gallery, hatch receivers and threshold](hand-escape-gallery.jpg)             | [invisible-hand-escape-gallery](../invisible-hand/escape-pod-gallery/README.md)                  |     7,462 |    11 |    1 |      86 |            2 |        2048 |
| [Boarding state with independently opened hatches](hand-escape-pod-access.jpg)         | [invisible-hand-escape-pod-access](../invisible-hand/escape-pod-gallery/scene/README.md)         |    95,110 |    72 |    1 |      86 |            2 |        2048 |
| [Express well from the upper landing](hand-express-turbolift.jpg)                      | [invisible-hand-express-turbolift](../invisible-hand/turbolift-shaft/README.md)                  |    13,492 |    24 |    0 |       0 |            2 |        2048 |
| [Observation watch from the upper threshold](hand-generals-quarters.jpg)               | [invisible-hand-generals-quarters](../invisible-hand/generals-quarters/README.md)                |    60,430 |    89 |    1 |     342 |            2 |         off |
| [Inlaid passage floor](hand-inlay-deck.jpg)                                            | [invisible-hand-inlay-deck](../invisible-hand/transfer-corridors/inlay-deck/README.md)           |       534 |     6 |    1 |     342 |            0 |        2048 |
| [Atmosphere curtain in its frame](hand-main-hangar-gate.jpg)                           | [invisible-hand-main-hangar-gate](../invisible-hand/main-hangar/flight-gate/README.md)           |       276 |    11 |    1 |     342 |            0 |        2048 |
| [Main hangar with individually mounted craft](hand-main-hangar-scene.jpg)              | [invisible-hand-main-hangar-scene](../invisible-hand/main-hangar-scene/README.md)                |   242,974 |   232 |    3 |   4,438 |            2 |         off |
| [Structural rails seen from below](hand-main-hangar-truss.jpg)                         | [invisible-hand-main-hangar-truss](../invisible-hand/main-hangar/roof-truss/README.md)           |     5,046 |    11 |    1 |     342 |            0 |        2048 |
| [Single hangar wall bay and service opening](hand-main-hangar-wall.jpg)                | [invisible-hand-main-hangar-wall](../invisible-hand/main-hangar/wall-bay/README.md)              |       630 |    12 |    1 |     342 |            0 |        2048 |
| [Flight deck and atmosphere curtain](hand-main-hangar.jpg)                             | [invisible-hand-main-hangar](../invisible-hand/main-hangar/README.md)                            |    34,854 |    24 |    3 |   4,438 |            2 |         off |
| [Observation bay, pane and sill](hand-observation-bay.jpg)                             | [invisible-hand-observation-bay](../invisible-hand/generals-quarters/observation-bay/README.md)  |       268 |    10 |    0 |       0 |            0 |        2048 |
| [Connected passage towards the turbolift lobby](hand-observation-route.jpg)            | [invisible-hand-observation-route](../invisible-hand/observation-route/README.md)                |    90,706 |    73 |    3 |   1,024 |            2 |        2048 |
| [Chamfered transfer opening](hand-portal-rib.jpg)                                      | [invisible-hand-portal-rib](../invisible-hand/transfer-corridors/portal-rib/README.md)           |       500 |     8 |    1 |     342 |            0 |        2048 |
| [Bronze rack and service hatch](hand-service-panel.jpg)                                | [invisible-hand-service-panel](../invisible-hand/transfer-corridors/service-panel/README.md)     |     1,034 |     8 |    1 |     342 |            0 |        2048 |
| [Multi-level cutaway from the bridge to the observation tower](hand-ship-layout.jpg)   | [invisible-hand-ship-layout](../invisible-hand/ship-layout/README.md)                            |   437,488 |   813 |   20 |   7,339 |            2 |        2048 |
| [Lit shoulder grille](hand-shoulder-grille.jpg)                                        | [invisible-hand-shoulder-grille](../invisible-hand/transfer-corridors/shoulder-grille/README.md) |       324 |     4 |    1 |     342 |            0 |        2048 |
| [Fluted structural support](hand-support-strut.jpg)                                    | [invisible-hand-support-strut](../invisible-hand/generals-quarters/strut/README.md)              |     1,212 |     9 |    0 |       0 |            0 |        2048 |
| [Curved transfer, shoulder lamps and inset service panels](hand-transfer-corridor.jpg) | [invisible-hand-transfer-corridor](../invisible-hand/transfer-corridors/README.md)               |    30,932 |    15 |    1 |     342 |            2 |        2048 |
| [Lateral passage and ceiling ring](hand-transfer-junction.jpg)                         | [invisible-hand-transfer-junction](../invisible-hand/transfer-corridors/junction/README.md)      |    68,018 |    52 |    3 |   1,024 |            2 |        2048 |
| [Turbolift cabin](hand-turbolift-cabin.jpg)                                            | [invisible-hand-turbolift-cabin](../invisible-hand/turbolifts/README.md)                         |     1,832 |    16 |    0 |       0 |            2 |        2048 |
| [Lobby with one car docked](hand-turbolift-lobby.jpg)                                  | [invisible-hand-turbolift-lobby](../invisible-hand/turbolifts/README.md)                         |     9,090 |    23 |    0 |       0 |            2 |        2048 |
| [Two landings in section](hand-turbolift-shaft.jpg)                                    | [invisible-hand-turbolift-shaft](../invisible-hand/turbolifts/README.md)                         |    10,418 |    14 |    0 |       0 |            2 |        2048 |
| [Main deck and landing positions](main-hangar-deck.jpg)                                | [main-hangar-deck](../invisible-hand/main-hangar-deck/README.md)                                 |    17,880 |     8 |    1 |   1,366 |            0 |         off |
| [Service lane markings](main-hangar-lane.jpg)                                          | [main-hangar-lane](../invisible-hand/main-hangar-deck/lane/README.md)                            |     1,102 |     5 |    1 |   1,366 |            0 |         off |
| [Pad ring and four keys](main-hangar-pad.jpg)                                          | [main-hangar-pad](../invisible-hand/main-hangar-deck/pad/README.md)                              |     1,368 |     7 |    1 |   1,366 |            0 |         off |
| [Dais and its outer ring](observation-dais.jpg)                                        | [observation-dais](../invisible-hand/kit/dais/README.md)                                         |     1,946 |     8 |    0 |       0 |            0 |        2048 |
| [Observation deck and platform positions](observation-deck.jpg)                        | [observation-deck](../invisible-hand/kit/README.md)                                              |    15,876 |    11 |    0 |       0 |            0 |        2048 |
| [Runway grilles and illuminated bars](observation-runway.jpg)                          | [observation-runway](../invisible-hand/kit/runway/README.md)                                     |     2,652 |     7 |    0 |       0 |            0 |        2048 |
| [Terminal island and inset lamps](observation-station.jpg)                             | [observation-station](../invisible-hand/kit/station/README.md)                                   |     1,000 |     7 |    0 |       0 |            0 |        2048 |
| [Twin stairs and upper walk](observation-transfer.jpg)                                 | [observation-transfer](../invisible-hand/kit/transfer/README.md)                                 |     2,702 |     9 |    0 |       0 |            0 |        2048 |

## Shared structural parts

| Frame                                     | Builder notes                   | Triangles | Draws | Maps | Mip KiB | Local lights | Shadow edge |
| ----------------------------------------- | ------------------------------- | --------: | ----: | ---: | ------: | -----------: | ----------: |
| [Annular walkway from above](walkway.jpg) | [walkway](../walkway/README.md) |     1,384 |     6 |    0 |       0 |            0 |        2048 |
