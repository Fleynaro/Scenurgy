# BARC Speeder

[Ground vehicles](../README.md) · [Source and changes](NOTICE.md) · [Builder](index.ts) · [Checks](../../../../../tests/unit/barc-speeder.test.ts)

Open **Models → Star Wars → BARC Speeder** at `/models.html?model=star-wars%2Fbarc-speeder`. This is a solo Republic repulsorbike from the Clone Wars, recognisable by its large forward duct, outboard pods, open controls and high saddle back. It is its own builder, not a livery of the narrow 74-Z. No rider is generated.

## Drawing and controls

The [official Databank](https://www.starwars.com/databank/barc-speeder) supplies the name, era and nominal 4.83 m length. The user's supplied drawing determines the remaining proportions; matching the source silhouette takes precedence over separately scaling it to the published width and height. The lower datum is the underside of the foot supports, not a hidden stand. +Y is up; the nose looks along +Z. The stock was split into 129 islands and assigned semantic surface owners. Of 32,500 triangles, 32,497 retain area on the 0.08 mm drawing grid. Degenerate facets are omitted. The runtime decodes only the selected optical tier. No external scene loader, artist UVs or supplied image maps are used. See [NOTICE](NOTICE.md).

| Fields | Meaning |
| --- | --- |
| `scale`, `breadth`, `spine`, `height` | Display ratio 0.74–1.4; transverse and longitudinal scales 0.92–1.12, height 0.93–1.10. |
| `lift`, `travel` | Clearance 0.13–0.65 m; extra rise 0.1–0.64 m, both before display scale. |
| `steerLimit`, `ribs` | Yaw per side 3–16° and 3–9 relief bands per upper grip. Bands are Near High/Ultra detail. |
| `shellTint`, `stripeTint`, `cheekTint` | Independent packed RGB enamel, flash and outer cowl colours. |
| `seatTint`, `trimTint`, `jointTint`, `strutTint`, `lightTint` | Upholstery, recesses, grips, hardware and rear marker. |
| `wear`, `gloss`, `variation`, `glow`, `seed` | Independent 0–1 surface parameters, 0–3 emission and deterministic integer seed 0–65535. |
| `lod` | Near (0), Medium (1), Far (2). Independent of the Eco, Standard, HD and Ultra material budgets. |

Republic, Courier, Frontier and Evening are editable parameter examples. Set **Hover height**, **Handlebar yaw** or **Saddle marker** live without rebuilding. The returned `station` contains the rest-space seat, both grips and both foot contacts keyed to their actual owners. To follow steering, transform each contact with its own part. Use `placeBarcSpeeder(id, at, yaw, patch, texture, quality)` for a separate rotated occurrence or `buildBarcSpeeder(patch, texture, quality)` at the origin.

The deck mount and conservative static proxy stay at the parked position during visual inspection. No mounted character, vehicle dynamics, simulation or fracture is represented. Projected coatings follow placement; the seed changes pigment, not geometry. No baked lighting. Geometry tiers preserve logical owners while dropping small fasteners and cable detail at distance; the shared deck deviation allowances are estimates, not certified geometric error bounds.


## Verification

Local SDK + Babylon NullEngine fixture at default geometry, HD coating, after live-part partition. Bytes include typed geometry, new UVs and the shared HD colour tile; they are not GPU allocation measurements.

| Distance | Triangles | Vertices | Preview bytes | Batches |
| --- | ---: | ---: | ---: | ---: |
| Near | 32,497 | 97,491 | 3,349,342 | 12 |
| Medium | 16,691 | 50,073 | 1,810,090 | 12 |
| Far | 9,893 | 29,679 | 1,152,982 | 12 |

Each level keeps the signed 144-triangle static contact proxy. The six targeted checks cover construction, optical picks of occupied surfaces around the empty station, envelope and contact consistency, presets, admitted extrema, bad input, procedural HD independence, placement, live motion, independent instances and reset. No mobile frame rate claim.

## Native preview

Babylon in Chromium, 1440 × 810, HD surface finish, Ultra geometry. The Ultra grip ribs bring the Near Republic model to 32,977 triangles. The gallery's deck and shadow are not part of the asset. All screenshots are diagnostic views, not material inputs.

![BARC Speeder, Republic ivory, three-quarter view](previews/near.jpg)

| Vacant saddle and rests | Turned bars |
| --- | --- |
| ![Station](previews/station.jpg) | ![Handlebar motion](previews/steer.jpg) |
| **Courier profile** | **Rear casing** |
| ![Courier, glacier](previews/glacier.jpg) | ![Rear](previews/back.jpg) |
| **Medium, same camera as Near** | **Far, fine cables omitted** |
| ![Medium](previews/mid.jpg) | ![Far](previews/far.jpg) |

[Frame recipes](frames.json) · [Drawing attribution and licence](NOTICE.md)
