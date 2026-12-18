# First public block on the Yablokova approach

Separate, opt-in metric scene patch on source page `15/21491/9901`, in the eastward expansion. For the main, unchanged connected route see [Yablokova approach](../../YABLOKOVA-APPROACH.md).

| Layer | Archive identity (feature index) | Included |
|---|---|---|
| Side road | `11855555` (132) | Source vertices 0–5, from the public T to the first bend only |
| Crossing | `740488` (182) | Both original path endpoints, worn white zebra and two observed signs with faces in both road directions |
| North walk | `10548035` (192) | All eight source vertices |
| South walk | `1681789` (195) | Last 11 vertices only; the lengthy approach past the block is not rendered here |

The dated local imagery on 2025-09-15 establishes the two walk materials, the flared side-road mouth, worn white stripes and signs. Two independent crossing views were used. The four station IDs and all selected metric source vertices are in [the source receipt](first-public-block.source.json). Widths, mouth flare, paint wear, heights and sign poses are reference-informed estimates, not surveying data. The three obscured structure groups are not promoted; no photos, vehicles, pedestrians, interiors or unidentified buildings are included.

[The compiler](compile-first-public-block.py) subtracts the established `7678982` road from this batch's asphalt and drivable area from the two sidewalks. Source crossing bars stay inside the main road, with an independent surface material. Sidewalk kerbs are their exposed boundary, not the artificial 96 m game cuts. The lowered curb at each exact archive walk terminal does not move the underlying roads or their route graph. The three game cells are `x8-z7`, `x9-z7`, `x9-z8`. [The renderer](first-public-block.ts) exports the identical full-scene and per-cell draw, exact bounds and metrics; preview scenes can omit this patch independently of the older 71 cells. There is no separate geographic-tile owner or new navigation/collision record.

Validate locally with Python 3 and Shapely 2.1: `python asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northeast-expansion/compile-first-public-block.py --check`. Focused geometry regression: `node node_modules/vitest/vitest.mjs run tests/integration/real-cities-north-central-yablokova-first-block.test.ts`. Babylon preview: orbit the first three-way junction, looking east past the two crossing signs from [799.66, 2.45, 710.78] toward [829, 1.30, 714.0], then compare from the inverse street direction or overhead. Until the rest of the expansion is modelled, these are surface QA views, not a fully reconstructed neighbourhood.
