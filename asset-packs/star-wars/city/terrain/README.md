# Coruscant · urban strata

This is the mechanical landscape, not the skyline. Use the **City / Terrain** card for bare districts, or give the builder a list of surveyed plazas and attach buildings at their returned bearing surfaces. The builder has no knowledge of particular towers, landmarks, the sky, or the World generator.

## What is above the trench floor?

![Senate District foundations, looking across open service cuts and three raised mounting plazas](./plazas.jpg)

**Senate District · foundations**. Three empty sites stand above a common deck of cut plates. The vertical variation comes from physical retaining walls, intakes, hoist banks and exposed underpasses. The through cuts are real openings between meshes, not dark stripes on a horizontal texture.

![Industrial canyon showing intersecting sunken routes, skybridges and layered mechanical decks](./canyon.jpg)

**Industrial canyon**. The same parts with a lower invert, a different subdivision, narrower joints, more crossings, higher service density and energized fittings. The third preset, **Unbroken plate**, removes the arterial cuts, bridges and mounting pads while retaining the secondary seams.

## Mount another skyline

```ts
import { buildCityTerrain } from "@scenurgy/star-wars-pack/city/terrain";

const district = buildCityTerrain({
  lod: 0,
  seed: 171,
  bounds: [2500, 3200],
  baseY: -218,
  pads: [{ id: "forum", x: 350, y: 20, z: 740, width: 410, depth: 520 }],
  avenues: [
    { id: "axis", bearing: 12, offset: 0, width: 126 },
    { id: "branch", bearing: -41, offset: 610, width: 95 },
  ],
  spanInterval: 400,
  power: 0.85,
});

const mount = district.padById("forum"); // centre at [350, 20, 740]
const deckY = district.heightAt(350, 740); // 20 m
```

- Coordinates are local metres, +Y up. A pad is an axis-aligned rectangle centred on `x,z`; use the **full** width and depth, allowing for any rotation or overhang of the object above it. The returned `pads` are snapshots. The named mount lookup is constant-time. Duplicate keys, overlapping interiors, out-of-bounds pads and inadmissible levels fail before fabrication.
- `meshes` contains the transient Gallery batches. Keep the query functions local to the builder; only send the batches and any plain data required by the renderer. The optional `heightAt(x,z)` probe takes the highest upward-facing emitted triangle, including sloped decks and LOD-specific roof plant. It scans the triangles for occasional placement/debugging, not every frame. Outside the bounds it returns `undefined`. Allow 1.5 mm at shared float32 edges. At a common edge the higher surface wins.
- `terraces` lists clipped convex bank contours and elevations. `spans` includes two bank IDs, an XZ centreline endpoint and level per side, and full deck width. A crossing is admitted only where both banks support the width, the grade is at most 32%, and no reserved foundation blocks it. Mounts take precedence over the lower district, so a supplied plaza may cover a trench. Underlying strata are not subtracted as an interior solid. This is a static exterior preview, not a collision, traffic, accessibility or routing claim.

## Controls

Controls combine independently. The card expresses fractions as percentages and uses narrower interactive limits than the typed API.

| Input                   | Effect                                                                                                                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pads`                  | Required list, possibly empty. Up to 384 named bearings. Each dimension is at least 2 m. The level is 60–5000 m above the invert.                                                                                      |
| `bounds`, `baseY`       | X and Z half-extents (900–30000 m each, default 5400) and bottom of the service district (−3000…1000 m, default −210).                                                                                                 |
| `seed`, `coverage`      | Unsigned 32-bit key and 8–820 initial compartments. Long-axis splits allocate an integer quota to each child; oblique cuts can split or remove plates. Maximum 1200 finished terraces.                                 |
| `concentration`, `seam` | 0…0.8 centre bias with fixed exterior boundaries; target seam width 1–100 m, at most one twenty-eighth of the shorter half-extent and reduced on narrow plots.                                                         |
| `slope`, `equipment`    | 0…0.24 fraction taken from the bottom width of a retainer, and 0…1 plant density. The central workshop pass is limited to 192 four-sided decks.                                                                        |
| `avenues`               | Up to eight full-length through cuts. Supply `[]` to remove the default fan. Bearing is degrees from +Z toward +X; offset is signed metres along the right normal. Full width is 12 m to half the shorter half-extent. |
| `spanInterval`          | 160–5000 m between candidate crossing stations; 0 removes the bridges. At most 440 accepted spans.                                                                                                                     |
| `panelPitch`            | 32–512 m per repeat of the wrapping mechanical sheet. UV charts follow local dimensions, including vertical walls.                                                                                                     |
| `power`                 | 0…1 controls only the amber and blue lens emission. No shadows, sun direction, ambient light or halos are painted into the PBR stock.                                                                                  |
| `lod`                   | 0 includes optical strips and fine roof work; 1 retains the main intakes and crossings; 2 drops the sheet and ancillary plant, not the structural survey.                                                              |

On the card, **Open arterial trenches**, **Connect matching banks** and **Show example foundations** switch the default fan, candidate pitch and three unoccupied supports respectively. The card's initial retaining undercut is 9%; the programmatic default is 8.5%.

## Cost and verification

The pack's two-pass writer groups by stock while preserving individual pick ranges for `city.land.pad.*`, `bank.*`, `route.*`, `crossing.*` and the invert. The same sheet bytes are shared among mapped finishes (512² at near, 256² at district, none at far). The editor's Eco / Standard / HD renderer settings are independent of geometric LOD.

| Preset at LOD 0               | Plates | Spans | Triangles | Geometry and shared sheet bytes |
| ----------------------------- | -----: | ----: | --------: | ------------------------------: |
| Senate District · foundations |    827 |    64 |    27,304 |                       3,071,376 |
| Industrial canyon             |    896 |   110 |    34,532 |                       3,589,096 |

The images use the actual Babylon Gallery viewer in Chromium at 1280 × 720, HD, Studio light, context on. They are not mobile timings. To reproduce after registration, with a new output directory:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs NEW_DIR asset-packs/star-wars/city/terrain/hd-review.json
npx vitest run tests/integration/assets/coruscant-terrain.test.ts
```
