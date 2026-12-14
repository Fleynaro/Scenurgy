# Star Wars spacecraft

[Star Wars pack](../README.md)

- **Ships:** [Arclight](ships/cruiser/README.md), [Venator](ships/venator/README.md), [Invisible Hand](ships/invisible-hand/README.md), [Millennium Falcon](ships/millennium-falcon/README.md), [LAAT/i](ships/laat/README.md), [Munificent](ships/munificent/README.md) and [Imperial Star Destroyer](ships/star-destroyer/README.md).
- **Imperial starfighters:** [TIE/ln Fighter](ships/tie-fighter/README.md), [TIE/IN Interceptor](ships/tie-interceptor/README.md) and [TIE/sa Bomber](ships/tie-bomber/README.md), sharing a [fitted pilot cell](shared/tie/README.md).
- **Rebel starfighters:** [T-65 X-wing](ships/x-wing/README.md), with folding S-foils and a detachable astromech.
- **Patrol craft:** [Slave I · Firespray-31](ships/slave-i/README.md), with a boarding ramp, a cargo hold and a cockpit.
- **Naboo spacecraft:** [Naboo Royal Starship](ships/naboo-royal-starship/README.md) and [Naboo N-1 Starfighter](ships/naboo-n1-starfighter/README.md).
- **Stations:** [Death Star](stations/death-star/README.md).
- **Shared implementations:** version-aware [exterior recipes](shared/exterior.ts), paint and common ship controls.

Folder paths do not form part of saved recipe identities. Public operations, stable provider IDs and Models URLs are exported by the pack unchanged.

The [Eta-2 Jedi Starfighter](ships/eta-2-jedi-starfighter/README.md) and [Vulture Droid](ships/vulture-droid/README.md) are standalone ships used in the [Invisible Hand Main Hangar](../levels/invisible-hand/main-hangar-scene/README.md).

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
| [Vulture Droid · Droid Starfighter](ships/vulture-droid/README.md) | Invisible Hand                | deck  |      7,108 / 2,968 / 1,032 |         396,312 |      10 |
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
