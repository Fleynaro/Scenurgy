# MTT · Multi Troop Transport

![MTT · Multi Troop Transport · Trade Federation · Babylon HD, deck](hd.jpg)

The deck stripes show the low clearance along the side skirts. Inspect the large curved brow separately from the smaller maintenance recesses.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars](../../../README.md) · [Controls](parameters.ts) · [Gallery and placement](index.ts) · [Deck contract](../../../shared/deck-vehicle/README.md) · [Checks](../../../../../tests/unit/invisible-hand-vehicles.test.ts)

Open **Models → Star Wars → MTT** at `/models.html?model=star-wars%2Fmtt`.
The default is the brown **Trade Federation** exterior, with a high rounded
brow, sloping inset front, skirted rear body and paired red side indicators.

![Squared stern, paired roof vents, side indicators and recessed grille](service-end.jpg)

![Trade Federation MTT, front plate and raised crest](trade-federation.jpg)

The [Star Wars Databank](https://www.starwars.com/databank/mtt) identifies
the transporter and supplies the nominal 35.94 m length and 10.54 m height.
Compare the [official side view](https://lumiere-a.akamaihd.net/v1/images/databank_mtt_01_169_efb8a98a.jpeg)
and the [environment artist's context](https://macemadunusus.artstation.com/projects/OoD8Ry).
The owner's close-up guided the framing, high brow, flared rear skirts and
panel colours; the 14.4 m width, clearances and smaller dimensions are artistic
estimates. The cheeks are closed decorative fairings. There is no working
mechanism, interior, unloading animation or passage through the front panel.

## Two scale choices

```ts
import { buildMtt, placeMtt } from "@scenurgy/star-wars-pack/vehicles/mtt";

const fullSize = await buildMtt(0); // 35.94 m, nose toward +Z
const display = await placeMtt("deck.7", [-3, 0, -9], Math.PI / 2, 1, {
  scale: 0.5, // 17.97 m for a compressed exhibition layout
  sideRows: 5,
});
```

`MttBuilder.build` uses the placement signature. `decodeMtt` supplies
`mttDefaults` for missing values. The browser uses `mttGallery`.
Use `scale` for a proportional change, not `length` alone. All authored
stations use a nominal 14.4 × 35.94 m plan. `beam` and `length` stretch
X and Z about the centre **after** nominal part edits; they also affect
the footprints. +Y up, +Z forward, yaw about +Y toward +X. The required
`star-wars:hand.deckMount` v1 sits at the centre of the receiving plane.
Eight pad faces lie on the deck. At x = ±1.92 m, the three pairs at z =
−11.08, 4.6 and 12.3 m are 1.24 × 2.78 m. The wider stance at x = ±5.42 m,
z = −12.1 m has 1.24 × 3.66 m pads. Apply the pad multipliers and both
scale ratios before checking a receiving floor. The display posts do not
assert dynamic support capacity.

## How the shell is divided

[Sections](sections.ts) loft stations of the form
`[Z, halfWidth, bottom, top, optionalCenterX]`. A signed power on the unit
circle changes a rolled rectangle into a softer oval. The [body](body.ts)
uses the same parameterization for the centre body, raised bridge and
undercroft. The dark belt crosses a straight segment of the rounded crest,
so shortening the crest does not detach its trim. The longitudinal rear
end of the cap is at `crestAft − crestTail`. The Gallery file reader
accepts the original 41-control schema, retaining the old cap datum
with zero extra overhang. Current controls add eight independent edits.

The [stern](stern.ts) uses a continuous squared wrap with a step under each
flank. Its folded bevels converge towards the shoulders. The aft extremum
is the lower frame edge at Z = −17.97 m. The edge rises forward at
`sternRake` metres per metre of height. Its two pairs of dark inspection
inserts, silver-grey rim, reveal walls, set-back vertical ribs and dark
backing are separate surfaces. The solid contact slopes with the rim and
stops at the recessed rib plane, not on top of the bezel. Spaces between
individual bars add 7 cm optical depth and are not physical openings.
Polished rim stock includes matching raised shoe collars; narrow scuffed
edges and uneven colours follow the actual plate boundaries. The rim
responds to `rimTint`, `wear` and `gloss` without recolouring the front.

The [raised spine](spine.ts) uses a flat top and two inclined bevels.
Each side carries an upper and lower row of circular reliefs, two banks
of individual square cells and two red markers above the rear skirt.
`spineVents=0` removes all circular roof reliefs. `grilleCount` changes
each side bank; `grateBars` instead controls the aft vertical grille.
The rear markers and front shoulder lenses have separate optical IDs.
The sloped strips use the measured local tangent and normal, so changing
the rise does not leave floating circles or a buried edge.

[Front](front.ts) works in a tilted local frame. Nested rings make the raised
lip, a closed panel fills the centre and two ribbons define the T-shaped
relief. The side cover grilles share the slope between adjacent stations.
The upper portholes, illuminated panels and grid of recesses are distinct
occurrences with deterministic row-major addresses. A ray can distinguish
`nose.crest`, `tower.slit`, the two `cheek.cap` parts, each side's signals,
rear `hull.stern` and each shoe. Paint does not alter the contact triangles.

**Separatist blue** combines a broad hull, denser roof vents and a wider grille.
**Dusty landing bay** shortens the transport, changes metal wear and removes
one side indicator. **Service display** adds taller supports and changes the
crest and side recesses. The lower-right frame below is a new combination of
boundary values, not a named style.

![Opposite view, raised service display, blue finish and an extra-wide short body](variants.jpg)

## Editable parameters

Local lengths are in nominal metres before X/Z stretch and display scale.
The nominal top is 8.3 + `crestHeight` above the hull datum; add
`standHeight` to obtain deck height before scaling. `cheekGap` is the
distance from the centreline to **one** cheek. `skirtEnd` is the forward
tip's Z coordinate. `lidRound` and `crestRound` are exponents: values
closer to 1 are more rounded. `lightCount=0` omits the upper red panes;
`cheekGrille=0` omits the two cheek grilles. Colours are packed sRGB.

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
| `sternRake`    | Rear rake (forward m / vertical m) |  0.12–0.38 | 0.01 |    `0.29` |
| `grateWidth`   | Clear grille width (m)             |  3.34–5.12 | 0.01 |    `4.38` |
| `grateInset`   | Grille recess along Z (m)          |  0.14–0.49 | 0.01 |    `0.27` |
| `grateBars`    | Vertical grate ribs                |       6–31 |    1 |      `23` |
| `crestTail`    | Rear cap overhang (m)              |      0–4.8 | 0.01 |     `4.4` |

## LOD and verification

Principal casings use 32 / 20 / 12 angular samples; the inclined front
uses 40 / 24 / 16. Near-only rim highlights, washers and grille seams
disappear first; side access latches and roof stamps simplify at distance.
The rear ribs are capped at 14 and 8 at medium and far levels. Their
recess, frame, side lights, main cell rows and contact planes remain. The table measures the default standalone instance.

| LOD | Vertices | Triangles | Geometry bytes | Draws | Parts | Pick ranges | Range JSON bytes | Contact bytes |
| --- | -------: | --------: | -------------: | ----: | ----: | ----------: | ---------------: | ------------: |
| 0   |   17,494 |     7,984 |        467,760 |    11 |   146 |         357 |           37,698 |        14,688 |
| 1   |   10,030 |     4,584 |        268,224 |    11 |   146 |         271 |           28,234 |        14,688 |
| 2   |    6,390 |     2,896 |        170,736 |    11 |   142 |         217 |           22,261 |        14,688 |

![Matched near, medium and far views, then rear, front and top checks](inspection.jpg)

Geometry bytes count typed positions, normals and indices only. Range JSON
is the compact serialization of the flat pick ranges; parent prefixes cost
extra. Independent static contact is the same across the three levels.

Run `npx vitest run tests/unit/invisible-hand-vehicles.test.ts` at the repository
root for direct SDK validation, optical and physical triangle probes, rotated
placement, parameter extremes and other unlisted mixtures. Use `npm run dev`
and the model URL above for visual review. These are actual 1344 × 854
Babylon.js Gallery viewer draws under Chromium WebGL2 / SwiftShader, studio
light at 1 and grid disabled. Contact sheets only tile and resize those
frames. This is local browser evidence, not a mobile performance test or a
versioned worker deployment. Exact perspective camera settings:

- Rear: eye [−23, 13.7, −24.5] toward [0, 2.48, −2.96], vertical FOV 0.82 rad.
- Front: [−22, 10.98, 42] toward [0, 4.97, 1.21], FOV 0.462.
- Rear LOD comparison: [−25, 15.2, −23] toward [0, 4.44, −3.45], FOV 0.835.
- Opposite: [28, 11.6, 47.9] toward [0, 4.99, 1.28], FOV 0.426.
- Raised display: [38, 13, −35] toward [0, 6.02, 0], FOV 0.58.
- Blue: [35, 14, 35] toward [0, 5, 0], FOV 0.564.
- Extra-wide stress case: [28, 12, 37] toward [0, 5.3, 0], FOV 0.53.
  Set `beam=19, length=24, sideColumns=5, sideRows=5, visorHeight=0.49, lidRound=0.92, cheekRadius=1.41, lightCount=3, skirtRise=4.95, crestHeight=1.25` over the defaults.
