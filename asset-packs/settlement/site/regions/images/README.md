# Signed promenade captures

These are Babylon.js/WebGL2 captures from actual cold-restored Site
pavement and building pages. See the [regional stock notes](../README.md)
for camera setup, owner counts, mesh measurements and scope limits.

- Before measured sidewalks: [aerial](promenade-before-aerial.jpg),
  [street](promenade-before-street.jpg).
- Same seed and views with measured sidewalks: [aerial](promenade-after-aerial.jpg),
  [street](promenade-after-street.jpg).
- A separate mixed block with paired ownership pages: [aerial](promenade-compact-aerial.jpg),
  [street](promenade-compact-street.jpg).

- A separate mixed block with measured shared grading: [aerial](grade-aerial.jpg),
  [angled view](grade-bird.jpg). See the [frontage measurements](../README.md) for what improved and what did not.

## Two oblique streets in one retained world

[Standard integration check](../../../../../tests/integration/settlement/city-directions.test.ts)
on `stage-1/world-generator`, catalog `2a0a9be7…`. Three requested
groups per side consume 16,074 of 16,384 survey stations. The ordinary
editor request gives each outlet its own pair of anchors; the engine
chooses the addresses, builders and details. The second anchor pair is
entered in reverse. The two travel tangents are +7.125° and −9.462°
in signed XZ, not a perspective effect.

![Both public streets and the original connecting road](city-two-angles.jpg)

![Eastern street with the nine-storey office](city-east.jpg)

Seed 70112 after journal recovery. Babylon.js 8, Chromium Headless Shell
WebGL2/SwiftShader, static review lighting, native Site upload and PBR
finishes. These orthographic cameras look down 76° at (0, 0, −23) with
1,250 m horizontal span, then 42° at (378, 8, 122) with a 450 m span
and 12° azimuth. The inspection rig assembled the original survey and
near pages X −10…12, Z −6…7 offline (2,061,957 indexed triangles).
This is not a simultaneous gameplay residency or frame-rate claim.

Each seed produced four houses, five apartment buildings, two shops and
one office. Across both seeds the actual base/slab projections span
84–457 m² and measured owner heights 6.5–54.6 m. Site occupancy budgets
remain separate: the largest single owner-page packet plus display keys
and cooked contact input was 1,608,326 B and 1,663,824 B respectively,
under the unchanged 3 MiB limit. Both sidewalk profiles (1.18 m west,
1.12 m east) are checked on both LODs across 11 and 10 road pages. The
tests independently read each doorway, apron and indexed support and
reject a real facade direction transplanted from the other street.

| Seed  | Street | Frontage occupied (−Z / +Z), m | Longest gap (−Z / +Z), m |
| ----- | ------ | ------------------------------ | ------------------------ |
| 70112 | West   | 44.79 / 51.31                  | 156.25 / 91.80           |
| 70112 | East   | 41.26 / 60.17                  | 189.70 / 163.70          |
| 4532  | West   | 45.09 / 52.49                  | 156.24 / 91.53           |
| 4532  | East   | 42.56 / 60.88                  | 188.95 / 164.19          |

The measured front is the ground-floor exterior wall span including its
door, **not** the graded reserve. Eligible tangent lengths are 355.24 m
west and 357.36 m east per side (385.27 m / 387.41 m including end
transitions). Gaps include empty ends. Address positions repeat between
these two seeds; heights, dimensions and finishes vary. The sparse
frontages, repeated rooflines and stepped central feeder are visible
limitations, not evidence of a finished dense city. A shorter 40-cell
run with six cells of offset on both sides exhausted this same bounded
search; no smaller count or grid fallback was substituted.

## Paired surveyed bearings

[CPU plan, seed 34921](urban-bearing.png) is a top-down depth projection
of the exact [cold test](../../../../../tests/integration/settlement/city-directions.test.ts).
+X points right and +Z down. The 992 × 1184 crop covers X [−20, 42),
Z [−60, 14) in 6.25 m stations (16 pixels per station). The
[inspection helper](../../../../../tests/integration/settlement/street-bearing-plan.ts)
reads original and near-page indexed triangles, stored vertex colors and
simple side lighting, including ground, actual connecting arms and all
18 premises. It submits 685,779 triangles offline including a one-page
halo, page by page. This is not Babylon rendering, gameplay residency
or a mobile benchmark. The empty center and gaps have not been filled.

Run from the repository root with Node 22.16.0:

```sh
SCENURGY_WRITE_STREET_PLAN=1 npx --no-install vitest run tests/integration/settlement/city-directions.test.ts -t 'ties two nonparallel' --maxWorkers=1 --minWorkers=1
```

## Connected core and edge

[Same-scale comparison](urban-link.png), seed 34921. Each panel
projects the live indexed near meshes of one independently reopened
world. The left panel has taller eastern development and the right
panel taller western development. The orange annotation follows the
observed controller at each change of direction on a continuous
door-to-door walk. It is not part of the street material. The
[measurement table](../README.md#same-seed-core-and-edge-swap) separates
observed floor area and slab heights from frontage coverage.

This is an offline CPU projection with a fixed parallel camera: 12 px
per 6.25 m station in X and the same physical scale in Z and elevation
projected as 0.8 Z − 0.6 Y. Both panels share the original survey and
fixed crop. Simple side lighting and vertex colours are diagnostic,
not Babylon PBR, GPU timing or camera residency.

From the repository root with Node 22 and Inkscape, regenerate the
temporary local sheet and export it (only the PNG is tracked):

```sh
SCENURGY_WRITE_LINK_PLAN=1 npx --no-install vitest run tests/integration/settlement/city-directions.test.ts -t 'public leads door' --maxWorkers=1 --minWorkers=1
inkscape urban-link.svg --export-type=png --export-filename=asset-packs/settlement/site/regions/images/urban-link.png
```

## Matched physical frontage readback

![Matched orthographic detail of the same nine eastern premises and measured frontage gaps](urban-contact.png)

These are two **offline CPU projections**, not Babylon screenshots.
No extra building fills the gap in this comparison. Each plan has
18 premises, nine along this eastern street. The same Director roles,
floor counts, original two local pins, streets and seed apply to both.
An unpinned house moves south from the middle of the right-hand side.
The longest right-hand gap drops from 71.10 to 47.93 m; the left-hand
one remains 49.04 m. This is redistribution, not a continuous street wall.

The sloped dimensions mark the longest empty interval on each side of
the 228.99 m straight section. End gaps count. Their endpoints come from
the measured ground-floor masonry, not from the taller roofs visible
here. Both images crop the same signed near pages at 16 px per 6.25 m
station. The full independent readbacks submitted 685,185 and 684,342
triangles, including the off-crop halos, one page at a time. These are
not live frame budgets. The 1.12 case adds the 50 m hard limit,
using the [uncut owner proof](../README.md#uncut-physical-index-proof-urbanrims-112-opt-in).

From the repository root (Node 22, Inkscape), regenerate the untracked
sheet and export its PNG:

```sh
SCENURGY_WRITE_CONTACT_PLAN=1 npx --no-install vitest run tests/integration/settlement/city-directions.test.ts -t 'retains signed contact width' --maxWorkers=1 --minWorkers=1
inkscape urban-contact.svg --export-type=png --export-filename=asset-packs/settlement/site/regions/images/urban-contact.png
```
