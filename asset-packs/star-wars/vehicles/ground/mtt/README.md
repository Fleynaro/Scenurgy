# MTT · Multi Troop Transport

![Trade Federation, parked on the Models inspection deck](hd.jpg)

[Star Wars](../../../README.md) · [Controls](parameters.ts) · [Builder and Models card](index.ts) · [Survey compiler](../../../../../tools/mtt-remake/README.md) · [Deck contract](../../../shared/deck-vehicle/README.md) · [Checks](../../../../../tests/unit/invisible-hand-vehicles.test.ts)

Open **Models → Star Wars → MTT** at `/models.html?model=star-wars%2Fmtt`.
This replaces the old loft in the existing `star-wars/mtt` card. The owner's
two OBJ drawings supply the shape. An offline pass retains the connected
surfaces and split normals, not the source images, material files or a
loadable scene. The live builder deforms those surfaces, fits new parts and
applies procedural materials. No asset server or OBJ loader is needed.
For a build audit, `await inspectMttSurvey()` reports the vertex and triangle
counts, both boundary sizes, byte count and recomputed SHA-256 without
exporting mesh buffers. The [Databank entry](https://www.starwars.com/databank/mtt)
is the original naming reference; the geometry here comes from the supplied
archive, not an image reconstruction.

![Warm painted plating, three-quarter view](trade-federation.jpg)

## The loading bay

Pick the round cover or select **Open loading bay** in the live controls. The cover,
its reverse, insignia and trim lift together. At 54% the telescopic carrier
starts to move. The intermediate guide travels half as far as the tray.
Reversing the slider parks both stages before closing the hatch.

![Transport with the cover raised and loading tray extended](open.jpg)
![Looking past the loading tray into the lined service opening](inspection.jpg)

The [bow](front.ts) joins the 23-corner cut in the hull to an opaque
bulkhead and caps the separate 20-corner lid. This is a loading recess,
not a traversable interior. There are no crew, payload or driving controls.
The static deck placement and its contact mesh stay in the **parked** pose;
only Models has this preview motion. A moving cover is not a dynamic door
collider. Keep the normal Models `bindMechanisms` partition when rendering
articulation; the raw paint batches intentionally cross the hinge.

## Two scale choices

```ts
import { buildMtt, mttGallery, placeMtt } from "@scenurgy/star-wars-pack/vehicles/mtt";

const parked = await buildMtt(0); // Existing hangar envelope, 35.94 m long
const first = mttGallery.presets[0];
if (first) {
  const measured = await mttGallery.build(first.values); // Models proportions, with controls
}
const display = await placeMtt("deck.7", [-3, 0, -9], Math.PI / 2, 1, {
  scale: 0.5,
  sideRows: 5,
});
```

The **Trade Federation** Models preset uses `beam=15.17` and
`riseRatio=1.293`, restoring the source aspect ratio at a length of 35.94 m.
The default unspecialised deck recipe remains 14.4 × 10.54 × 35.94 m
(X × Y × Z) for existing hangars. `riseRatio` and `beam` do not alter the length.
Use `scale` to resize all three axes together.

The first preset spans 15.17 × 13.59 × 35.94 m in Babylon. Its conservative
13.63 m bounding height includes clearance above the brow.

The origin is the `star-wars:hand.deckMount` v1 socket on the receiving
plane. +Y is up, +Z points forward and positive yaw turns +Z toward +X.
Eight rubber shoes sit on the plane. Before stretching, the three pairs
at X = ±1.92 run along Z = −11.08, 4.6 and 12.3. A wider pair is at
X = ±5.42, Z = −12.1. The first aft pair measures 1.24 × 3.66 m; the
others measure 1.24 × 2.78 m before applying the pad multipliers.

## How the shell is divided

[Sections](sections.ts) deforms 4,820 split corners and 4,332 source
triangles. The editor scales the crest, shoulders and flared skirts with
continuous positional influences. It rotates each split normal by the
change in its face direction before applying the inverse transpose of the
global stretch. Nominal stations are control points, not a new bounding box
for each flap. The drawing keeps its original slight asymmetries.

[Plating](spine.ts) clips the service doors, seals, side panes and double
banks of roof vents to their supporting triangles. Their addresses belong
to the vehicle, not the paint. For example, `mtt.port.signal.0`,
`mtt.nose.lid.crest` and `mtt.hull.stern.grate` are distinct pick owners.
[The stern](stern.ts) has a solid sloped frame and a recessed bed behind the
individual slats. A contact query sees the bed rather than the gaps between
the slats. The body has enamel over alloy, exposed rim metal, dark joints
and separately controlled lenses. Tint, clear coat, scuffing and grain do
not move the contact surfaces.

![Aft view: recessed slats, ribbed roof and side lights](service-end.jpg)

**Separatist blue** uses cool paint, a broader hull and denser roof vents.
**Dusty landing bay** shortens the body and increases wear. **Service
display** raises the stands and adjusts the crest and side recesses.

![Separatist blue in profile](variants.jpg)

## Editable parameters

The table lists the **deck recipe**, not the overrides of a named preset.
Gallery imports of older 41- and 49-field recipes receive explicit defaults
for the newer fields. All distances are nominal metres before stretch and
display scale. The envelope height is
`(8.3 + crestHeight + standHeight) × riseRatio × scale`. A side count of
zero removes that feature. Individual panels and slats simplify at distance.
Colours are packed sRGB.

| Control        | What changes                       |      Range | Step |   Default |
| -------------- | ---------------------------------- | ---------: | ---: | --------: |
| `scale`        | Display scale ×                    |      0.2–2 | 0.01 |       `1` |
| `standHeight`  | Raise on supports (m)              |        0–3 | 0.01 |       `0` |
| `padWidth`     | Pad width ×                        |  0.65–1.35 | 0.01 |       `1` |
| `padLength`    | Pad length ×                       |    0.6–1.4 | 0.01 |       `1` |
| `shellTint`    | Transport plating                  | RGB 24-bit |    1 | `#593A2C` |
| `trimTint`     | Service strips                     | RGB 24-bit |    1 | `#412921` |
| `jointTint`    | Reveals                            | RGB 24-bit |    1 | `#261E20` |
| `strutTint`    | Panel edges                        | RGB 24-bit |    1 | `#795B46` |
| `lightTint`    | Side lights                        | RGB 24-bit |    1 | `#A9221C` |
| `gloss`        | Clear finish                       |        0–1 | 0.01 |    `0.33` |
| `wear`         | Scuffing                           |        0–1 | 0.01 |    `0.54` |
| `variation`    | Plate tonal range                  |        0–1 | 0.01 |    `0.46` |
| `glow`         | Indicator intensity                |        0–3 | 0.05 |    `0.05` |
| `lod`          | Geometry detail                    |        0–2 |    1 |       `0` |
| `length`       | Overall length (m)                 |      24–42 | 0.01 |   `35.94` |
| `beam`         | Overall breadth (m)                |      11–19 | 0.01 |    `14.4` |
| `crestHeight`  | Dorsal cap rise (m)                |  1.25–3.42 | 0.01 |    `2.24` |
| `crestWidth`   | Dorsal cap width (m)               |   4.2–6.12 | 0.01 |    `5.46` |
| `crestFore`    | Dorsal cap front Z (m)             |   9.2–11.6 | 0.01 |    `10.8` |
| `crestAft`     | Dorsal cap rear Z (m)              |   1.2–3.56 | 0.01 |    `1.91` |
| `crestRound`   | Dorsal cap rounding                |     0.48–1 | 0.01 |     `0.8` |
| `visorHeight`  | Brow glass height (m)              |  0.17–0.49 | 0.01 |    `0.29` |
| `seamWidth`    | Band width (m)                     |   0.6–1.68 | 0.01 |    `1.14` |
| `seamZ`        | Band centre Z (m)                  |    3.7–6.2 | 0.01 |    `4.76` |
| `sideRows`     | Service recess rows                |        1–5 |    1 |       `4` |
| `sideColumns`  | Service recess columns             |        1–5 |    1 |       `3` |
| `sensorCount`  | Upper porthole count               |        1–6 |    1 |       `4` |
| `lightCount`   | Light panes per side               |        0–3 |    1 |       `2` |
| `lidWidth`     | Hatch width (m)                    |   3.1–4.81 | 0.01 |    `4.02` |
| `lidRound`     | Hatch rounding                     |  0.24–0.92 | 0.01 |    `0.66` |
| `lidBevel`     | Hatch edge relief (m)              |   0.08–0.5 | 0.01 |    `0.18` |
| `lidInset`     | Inlay width fraction               |  0.22–0.78 | 0.01 |    `0.41` |
| `cheekRadius`  | Cheek radius (m)                   |  0.89–1.41 | 0.01 |    `1.18` |
| `cheekGap`     | Cheek centre X (m)                 |  2.64–3.79 | 0.01 |    `3.14` |
| `cheekHeight`  | Cheek root height (m)              |   3.5–5.63 | 0.01 |    `4.64` |
| `cheekGrille`  | Cheek vent blades                  |       0–11 |    1 |       `7` |
| `skirtRise`    | Side skirt crest (m)               |  3.51–4.95 | 0.01 |    `4.17` |
| `skirtEnd`     | Skirt leading edge Z (m)           | -0.81–2.75 | 0.01 |    `0.48` |
| `skirtSplay`   | Flare width fraction               |     0.38–1 | 0.01 |    `0.81` |
| `recessHeight` | Rear grille height (m)             |  0.32–0.71 | 0.01 |    `0.48` |
| `grilleCount`  | Rear grille cells                  |       2–13 |    1 |       `8` |
| `rimTint`      | Rear rim and post caps             | RGB 24-bit |    1 | `#69777E` |
| `spineRise`    | Spine roof bevel rise (m)          |  0.66–1.36 | 0.01 |    `1.04` |
| `spineVents`   | Roof vents per row                 |        0–7 |    1 |       `4` |
| `sternRake`    | Rake control (relative to source)  |  0.12–0.38 | 0.01 |    `0.29` |
| `grateWidth`   | Clear grille width (m)             |  3.34–5.12 | 0.01 |    `4.38` |
| `grateInset`   | Grille recess along Z (m)          |  0.14–0.49 | 0.01 |    `0.27` |
| `grateBars`    | Vertical grate ribs                |       6–31 |    1 |      `23` |
| `crestTail`    | Rear cap overhang (m)              |      0–4.8 | 0.01 |     `4.4` |
| `riseRatio`    | Vertical drawing scale ×           |  0.86–1.36 |0.001 |       `1` |
| `rackTravel`   | Loading platform stroke (m)        |    1.8–4.1 | 0.01 |    `3.72` |
| `panelCount`   | Longitudinal armour courses        |        3–9 |    1 |       `6` |

## LOD and verification

Near retains the full survey. Mid drops small hardware and Far keeps the
silhouette, hatch, service indicators, vent banks and display shoes. Stern
slats are capped at 14 and 8 at Mid and Far. At Near, **Eco**, **Standard**,
**High** and **Ultra** control treads, clips, slat edges and fasteners
independently of the texture setting. Contact uses the same full,
closed survey at all three distances.

The following counts are from the **Trade Federation** recipe, Standard
geometry. They count raw builder batches before the Models worker separates
moving and stationary owners, not draw calls for the entire lit scene.

| LOD | Triangles | Geometry bytes | Batches | Parts | Pick ranges | Contact bytes |
| --- | --------: | -------------: | ------: | ----: | ----------: | ------------: |
| 0 | 7,508 | 547,512 | 11 | 263 | 407 | 169,164 |
| 1 | 6,606 | 493,284 | 11 | 247 | 332 | 169,164 |
| 2 | 4,927 | 369,234 | 11 | 124 | 157 | 169,164 |

Run `npx vitest run tests/unit/invisible-hand-vehicles.test.ts tests/unit/invisible-hand-hangar-placement.test.ts`
to check stock integrity, the SDK assembly, surface rays, deck placement,
mixed slider limits and the opening sequence. For the gallery overview see
[Native Gallery review](../../README.md#native-gallery-review). All images
use native Babylon in Chromium with HD materials, the studio deck and no
grid, at 1536 × 864. The first image uses Standard geometry; the remaining
views use Ultra. They show Near geometry, not a frame-time benchmark.

| Image | Preset | Eye → target | Vertical FOV (rad) | Bay |
| --- | --- | --- | ---: | --- |
| trade-federation.jpg | Trade Federation | [-29, 10.4, 36] → [0, 5, 2.1] | 0.6 | Closed |
| service-end.jpg | Trade Federation | [24, 14, -35] → [0, 4, -5] | 0.62 | Closed |
| variants.jpg | Separatist blue | [42, 7.1, 3.5] → [0, 4.5, 0] | 0.57 | Closed |
| inspection.jpg | Service display | [-3.9, 6.05, 23.4] → [0, 6.45, 12.4] | 0.57 | Open |
| open.jpg | Trade Federation | [-17.4, 9.55, 29.2] → [0, 6.42, 5.9] | 0.64 | Open |
