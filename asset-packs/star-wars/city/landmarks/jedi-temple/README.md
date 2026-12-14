# Jedi Temple · Coruscant exterior

[Landmarks](../README.md) · [Controls and defaults](controls.ts) · [Indoor assembly](../../../levels/jedi-temple/assembly/README.md) · [Review recipes](hd-review.json)

![The Temple amid the district towers](../../coruscant/sanctuary.jpg)

**Models → Star Wars → City / Landmarks → Jedi Temple · Coruscant.** The same [builder](index.ts) occupies a single [reserved pad](../../coruscant/plan.ts) in the district, with a clear setback on each side. It is not a procedural skyscraper variant and never consumes either saucer address. The [Temple name](../../../levels/jedi-temple/README.md) follows the existing interior. The five supplied visual studies guide the massing, tapered courtyard spires and double-guardian procession. Dimensions are this editable model's metres, not a claim about canonical construction drawings.

![The independent five-spire precinct](overview.jpg)

## Three scales, one frame

- **Precinct.** The origin is the pad's top centre. +Y points up; the approach faces −Z. Width and depth include the forecourt. The default pad imprint is 840 × 840 m. [Masonry](masonry.ts) extends a perimeter plinth into a battered stone envelope with paired reveals, stepped pylons, projecting shoulders, roof terraces and lantern galleries.
- **Roof.** [Spire construction](spires.ts) puts four Council spires around the taller axial spire. The upper arcade has open space between swept arch ribs, radial pin finials and a lantern. The centre has four flaring blades with curved undercuts instead of a circular cap. The height is parapet height + 5.5 m per terrace + central tower height, or 728 m by default.
- **Pedestrian.** The [entrance](approach.ts) has a 2.4 × 2.8 m aperture, less than 0.3% of the plot width. Three flights of eight real steps, landings, a centre runner, two robed votive carvings and four deep pilasters belong to the approach. The forecourt, clear opening, vestibule depth and figures do not grow with the macro shell.

![Human-scale entrance between two carvings](entrance.jpg)

![Five crowns and open upper arches](spires.jpg)

## Placement and joins

```ts
import { buildJediTempleExterior } from "@scenurgy/star-wars-pack/city/landmarks/jedi-temple";

const temple = buildJediTempleExterior({
  x: -1510,
  y: 20,
  z: 1340,
  width: 840,
  depth: 840,
  power: 0.65,
  lod: 1,
});
// temple.meshes are already placed. Do not apply the translation twice.
// temple.entrance = public approach; temple.socket = indoor-side socket.
```

The two `levels:Passage` ports use the Levels `square` profile (a rectangle, not necessarily equal sides). Positions are floor centres. The public bearing is −π/2, the indoor bearing +π/2. The 12 m default sleeve has a real floor, lateral walls and soffit. The [focused test](../../../../../tests/integration/assets/jedi-temple-exterior.test.ts) takes the real connected interior's `entrance.socket`, applies a rigid `matePose` and checks the opposing frames with `matchTempleDoors`. A 5 cm width mismatch fails. This proves the threshold fit only: **no indoor assembly, walk controller, saved World binding or whole-building clearance claim** is included. Changing an opening may require an explicit Levels adapter.

## Parameters

[The domain table](controls.ts) is authoritative: columns are minimum, maximum, step, default, display name and group. [Inherited Temple fields](../../../levels/jedi-temple/halls/controls.ts) reuse the same units. The Models card exposes 38 numeric controls. Three editable presets change only numbers; there is no style branch. The API additionally takes signed placement `x/y/z` in metres, default zero, bounded by ±12,000 m for stable local precision. Width and depth include the entire stair.

| Group              | Controls                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Terraces           | `width`, `depth`, `height` (m); `taper` roof-to-plot ratio; `dado` foundation-to-parapet ratio; `tiers`, `flutes`, `bays` counts                                                      |
| Towers             | `setback` pair spacing / roof; `tower` (m); `satellite` relative corner height; `radius` (m); `slenderness` relative corner radius; `flare` blade reach / radius; `prongs` per corner |
| Gateway            | `steps` per flight; `riser`, `tread`, `flightWidth`, `runner`, `guardian`, `sleeve`, `portalWidth`, `portalHeight` (m)                                                                |
| Pigment and finish | `wall`, `trim`, `stone`, `floor`, `inlay`, `metal`, `gold`, `fabric`, `softLight` (sRGB8 integers); `grain`, `polish`, `power` (0–1); `seed` for mineral stock                        |
| Representation     | `lod` 0, 1 or 2; material quality is selected separately by the viewer                                                                                                                |

![An editable six-tier variant](terraces.jpg)

![Roof terraces, cruciform central cap and detached Council towers](roof.jpg)

## Exterior finishes

The [exterior stock](finishes.ts) uses mineral grey masonry, lighter stair risers and slate recesses. The new `metal` control sets the satin alloy on the large crown faces and guardians independently from the narrow silver leaf (legacy key `gold`). Their different roughness values preserve the silhouette in neutral daylight. All three presets use the same restrained range; the individual colour controls remain unrestricted. The original indoor bronze is unchanged.

## Verification and rendering

The module reuses the indoor Temple stock ledger, anonymous stonework sculpture, optical vocabulary and PBR mineral charts. Batched finish ranges retain stable semantic owners such as `hall.temple.gate.left.carving` and `hall.temple.sanctum.central.head.blade0`. `prepareJediTempleExterior` additionally seals the LOD-independent contact mesh for `verifyJediTempleExterior`. Contact follows the stairs, sleeve and main solids. Ornament is optical; shafts use fixed 12-sided proxies, not a walkable upper interior. Lamps emit separately from stone; switching power leaves the tested pigment maps and geometry unchanged. The viewer supplies the sky, sun, shadows and two practicals.

| LOD | Triangles | Draw batches | Model bytes |
| --- | --------: | -----------: | ----------: |
| 0   |     22360 |           12 |     3789088 |
| 1   |     13250 |           12 |     1429052 |
| 2   |      5346 |           11 |      301404 |

At distance, the three LODs shed trim, post detail, mineral maps and tower tessellation while retaining the public aperture, stairs, five axes and main silhouette. The review plan holds camera and geometry fixed for Eco, Standard and HD. The same camera keeps all five spires visible, while the cheapest model simplifies the flutes to recessed strips. The HD pass uses a 2048² shadow map and 8× material anisotropy. Each of the three mineral charts has a largest level of 512² at LOD0 and 256² at LOD1; LOD2 skips the maps. Figures above count model buffers with map storage, not scene lighting or device residency. Chromium/SwiftShader review is not a phone benchmark.

```sh
npx vitest run tests/integration/assets/jedi-temple-exterior.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 \
  node tools/provider-fixtures/asset-review.mjs /tmp/temple-review \
  asset-packs/star-wars/city/landmarks/jedi-temple/hd-review.json
```
