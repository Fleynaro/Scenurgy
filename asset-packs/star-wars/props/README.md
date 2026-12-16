# Star Wars props

[Star Wars pack](../README.md)

[Lightsabers](lightsabers/README.md) is a single editable Models card for full, double and detached hilts. It includes owner presets, optical blade controls and a close-up view of the exposed joint.

The [console](console/README.md) has an independent Models card and provider. Its geometry, parameters, materials and physical bounds are configured without constructing any level or spacecraft. Its display and switches are visual markings, not connected systems.

The [Theed Palace furnishing kit](theed-palace/README.md) supplies independent throne, council desk, high-back chair, urn, robed statue and wall light builders. Floor supports and wall mounts are stable interfaces, not implicit placement offsets. The interior and palace cards may compose the props without baking them into the shell.

The [Invisible Hand furnishings](invisible-hand/README.md) supply an observation seat, tactical table, wing console and beacon stand. Each has its own editable Models card and can be placed independently of the complete General’s Quarters.

The [walk-in wing console](invisible-hand/walk-in-console/README.md) is a separate provider. Its open mouth and standing area are physical; the original pedestal console remains independently available for older recipes.

[Invisible Hand hangar equipment](invisible-hand/hangar-equipment/README.md) consists of six independently mountable service fixtures. [R-series and B1 droids](droids/README.md) can be placed separately from the hangar.

## Native Gallery review

The deck is an inspection surface, not a room or a substitute for mounting. Furnishings use a matte receiver. Hardware rests on panels unless its [ceiling attachment](shared/mounted-inspection.ts) calls for a view from below. In that case a single local inspection light follows the scaled geometry, the receiver is omitted and the camera elevation follows the width-to-drop ratio. The overhead and pedestal manipulators share one builder page but have independent cards and frames.

In **Models**, select the indicated preset, set **Scene** on, **Studio** at 100%, **HD**, Grid off and **Views → Scene view**. The geometry is still the chosen LOD. The [pack registry](../gallery.ts) only supplies a presentation hint; turning context off restores the neutral inspector. These are native 1536 × 864 Babylon captures from Chromium 134/SwiftShader, not source textures or pre-lit assets. They are visual references, not byte-level goldens.

Run the [capture tool](../../../tools/provider-fixtures/asset-review.mjs) from the repository root with a **new** output directory. The [review plan](hd-review.json) uses zero-based preset indices. Compare the raw frames with the builder pages below before replacing a reviewed image. For the R-series astromech use the [dedicated plan](droids/astromech/review.json) for the extended set and its precise cameras.

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs review-sw-props asset-packs/star-wars/props/hd-review.json
```

Numbers below are measured on the displayed presets. The three triangle counts come from independently built near, medium and far projections. Mesh bytes and batches describe only the **near** subject, not the camera, lighting, shadow passes or GPU allocations. The HD inspection used one 2048² shadow map and a 32² procedural reflection cube (32,760 RGBA8 bytes with mips). Ceiling views omit the floor draw. Palace fabric and stone use procedural relief in standalone near views only. This adds one XYZ attribute (12 GPU bytes per detailed vertex) but no texture bitmap, extra material batch or high-detail allocation in the distant representations. These are repeatable workload counts, not a mobile frame-time claim.

| Model                                                                                      | Preset             | Stage | Near / mid / far triangles | Near mesh bytes | Batches |
| ------------------------------------------------------------------------------------------ | ------------------ | ----- | -------------------------: | --------------: | ------: |
| [Invisible Hand · Escape pod hatch](invisible-hand/escape-pod-hatch/README.md)             | Docked             | deck  |     10,956 / 5,012 / 2,036 |         622,536 |       9 |
| [Invisible Hand · Escape pod interior](invisible-hand/escape-pod-hatch/interior/README.md) | Boarding tube      | deck  |        2,944 / 1,452 / 304 |         165,120 |       5 |
| [Broadside · armoured display](invisible-hand/broadside-deck/station/README.md)            | Graphite crown     | deck  |      6,200 / 3,840 / 1,212 |         373,008 |       8 |
| [Broadside · illuminated festoon](invisible-hand/broadside-deck/festoon/README.md)         | Carmine run        | deck  |      5,656 / 4,072 / 1,456 |         316,560 |       6 |
| [Broadside · banded canisters](invisible-hand/broadside-deck/canisters/README.md)          | Apron row          | deck  |        9,480 / 4,560 / 720 |         604,080 |       5 |
| [Bridge console rail](invisible-hand/command-bridge-fittings/console/README.md)            | Bridge perimeter   | deck  |          1,080 / 792 / 404 |          61,632 |       6 |
| [Bridge operator terminal](invisible-hand/command-bridge-fittings/terminal/README.md)      | Bridge operator    | deck  |          1,180 / 760 / 412 |          72,072 |       7 |
| [Suspended bridge display](invisible-hand/command-bridge-fittings/pendant/README.md)       | Bridge overhead    | deck  |          1,332 / 708 / 220 |          79,608 |       7 |
| [Bridge operator seat](invisible-hand/command-bridge-fittings/seat/README.md)              | Watch seat         | deck  |            816 / 560 / 384 |          50,976 |       6 |
| [Bridge command chair](invisible-hand/command-bridge-fittings/chair/README.md)             | Command bridge     | deck  |        2,020 / 1,228 / 572 |         130,872 |       7 |
| [Overhead cargo manipulator](invisible-hand/hangar-equipment/manipulator/README.md)        | Cargo rail         | deck  |      7,456 / 3,016 / 1,248 |         487,488 |       5 |
| [Deck maintenance arm](invisible-hand/hangar-equipment/manipulator/README.md)              | Folded service arm | deck  |        5,068 / 2,204 / 920 |         332,040 |       5 |
| [Domed utility cylinders](invisible-hand/hangar-equipment/utility-cylinder/README.md)      | Apron cluster      | deck  |        3,552 / 1,536 / 588 |         210,240 |      10 |
| [Wall-mounted reservoir rack](invisible-hand/hangar-equipment/wall-tanks/README.md)        | Wall pair          | deck  |          2,644 / 980 / 340 |         171,192 |       5 |
| [Suspended ventilation unit](invisible-hand/hangar-equipment/duct-fan/README.md)           | Roof intake        | deck  |        3,144 / 1,704 / 532 |         187,056 |       4 |
| [Suspended cable harness](invisible-hand/hangar-equipment/cable-harness/README.md)         | Roof festoon       | deck  |          2,064 / 852 / 452 |         122,976 |       6 |
| [R-series astromech](droids/astromech/README.md)                                           | R2-D2              | deck  |    22,192 / 10,816 / 3,240 |       1,297,824 |      13 |
| [B1 battle droid](droids/b1-battle-droid/README.md)                                        | Hangar watch       | deck  |      8,540 / 4,828 / 2,304 |         551,784 |       6 |
| [Tactical table](invisible-hand/tactical-table/README.md)                                  | Observation deck   | deck  |        8,264 / 2,936 / 884 |         494,640 |       7 |
| [Observation seat](invisible-hand/observation-seat/README.md)                              | General’s quarters | deck  |            980 / 720 / 420 |          60,504 |       6 |
| [Observation beacon](invisible-hand/beacon-stand/README.md)                                | Window triplet     | deck  |        2,580 / 1,332 / 496 |         163,896 |       6 |
| [Wing console](invisible-hand/wing-console/README.md)                                      | Side station       | deck  |        3,340 / 1,436 / 448 |         201,864 |       6 |
| [Walk-in wing console](invisible-hand/walk-in-console/README.md)                           | Open station       | deck  |      6,264 / 3,080 / 1,176 |         356,688 |       7 |
| [Palace throne](theed-palace/throne/README.md)                                             | Council throne     | deck  |          1,696 / 992 / 640 |         106,224 |       5 |
| [High-back chair](theed-palace/high-back-chair/README.md)                                  | Throne room        | deck  |            956 / 612 / 308 |          57,528 |       4 |
| [Council desk](theed-palace/council-desk/README.md)                                        | Royal council      | deck  |          2,096 / 980 / 364 |         115,488 |       3 |
| [Foyer urn](theed-palace/urn/README.md)                                                    | Stair finial       | deck  |            704 / 368 / 200 |          41,088 |       2 |
| [Hooded votive](theed-palace/statue/README.md)                                             | Northern Hall      | deck  |          1,640 / 736 / 372 |          99,168 |       2 |
| [Palace sconce](theed-palace/sconce/README.md)                                             | Marble column      | deck  |          1,164 / 476 / 212 |          72,072 |       4 |
| [Control console](console/README.md)                                                       | Generator lookout  | deck  |        7,292 / 2,580 / 600 |         448,776 |       8 |

### Close inspection

These optional shots use the same near preset, materials, light rig and geometry as the corresponding overview. Only the camera changes. Coordinates are local metres; FOV is vertical in radians. No crop or enlargement is applied to the overview image.

| Detail                                             | Eye            | Target    | FOV |
| -------------------------------------------------- | -------------- | --------- | --: |
| [Palace throne](theed-palace/throne/hd-detail.jpg) | 1.5, 1.46, 2.1 | 0, 0.8, 0 | 0.4 |
