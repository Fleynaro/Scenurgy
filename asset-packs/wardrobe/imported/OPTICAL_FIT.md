# Ara glasses · one registration family

These are the original [Ara exports](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/core/garments/beach.ts),
not new approximations, a complete avatar per accessory, or three colours of one model.
See the pinned [code and export notice](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE)
and [MakeHuman CC0 notice](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/scripts/ASSETS_LICENSE.txt).
The engine imports neither the upstream tooling nor textures.

All glasses use the same removable `body:eyewear` slot and bind to the existing head.
A change of finish modifies lens opacity, tint, frame tint and roughness, never the
source vertex stream. Width, nose and ear registration are measured at fit time,
before the selected pose; changing the head pose is a single rigid operation.

| Source selector | Data kept | Contact |
| --- | --- | --- |
| `aviators` | Teardrop lenses, metal double bridge, two original pads | Articulated pads on the nose; temples on each ear |
| `sunglasses` | Rounded-rectangle lenses and wider metal temples | Integral saddle; no extra nose pads |
| `sunglasses_sleek` | Raised outer corners, thick acetate rims | Integral saddle; no extra nose pads |

## Reusing the calibration

1. Export only an original accessory's two primitives in the neutral reference
   coordinates. Store the item's stable identifier, material labels and source
   hash with its licence record. Do not combine clothes, hair, textures or a
   posed head with these geometry streams.
2. Offline, `tools/ara-wardrobe/optical-catalog.py` verifies exact source bytes,
   finds physically disconnected surface islands, identifies the two temples,
   rims, bridge, optional top bar and pads by position and shape. It reads tube
   radii, hinge, ear rest, end stations and nose station from measured UV rings.
   A second pass reverses the vertex numbering and triangle order. Role receipts
   and station metadata must match. Missing or ambiguous roles stop admission.
3. In the engine, build one wearer frame from the actual eye and ear anchors.
   Both lenses and rims share a single placement. Seat pads, or just the
   interior of a saddle, against the wearer's actual nasal triangles. The hinge
   seats in the nearest existing rim span. A finite tube, with radius from the
   source, goes over the helix and tucks behind it. No new contact geometry
   is visible or emitted.
4. The pinned ride-along tests check original visible face totals, native
   normals, ear and nose support, tip clearance, actual crossings, material-only
   changes, rigid turns, removal and six physical figures. A screenshot is
   optional diagnostic evidence until visual review; it cannot replace those
   checks. The supported class is twin-lens spectacles with two temples and a
   bridge. A forehead strap, visor or unsupported morphology is not silently
   treated as another pair of glasses.

## Source integrity and surface repair

The extraction keeps the GLB's position, normal and UV samples before fitting.
Index values may be compacted; zero-area triangles at a disc pole are not visible
faces. Each fitted temple retains the measured thickness of the source stock.
If an original rim exhibits twisted tube segments at near-vertical tangents,
both rim loops are transported consistently on the original station centres,
preserving radius, chart and face count. This is a small geometric correction,
not a claim that every fitted vertex matches the neutral export.

The canonical GLBs stay outside the repo. To rebuild, place the original
`ara-aviators.glb` in the first input directory and `sunglasses.glb` and
`sunglasses_sleek.glb` in the second. Prepare a new output folder with a copy
of the already admitted `generated/original-aviators.ts` as the byte witness.
Run from the repository root:

```sh
python tools/ara-wardrobe/optical-catalog.py AVIATORS_DIR OTHER_EXPORTS_DIR NEW_OUTPUT
npx vitest run tests/integration/assets/ara-optical-catalog.test.ts tests/integration/assets/ara-original-aviators.test.ts tests/integration/assets/ara-wardrobe-source.test.ts
```
