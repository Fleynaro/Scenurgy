# Ara · game pigment and Models delivery baseline

Reference test fixture: active Human, Near, first preset, same shirt, jeans
and boots, 512×512 RGBA maps. The boot's lining is a separate draw from the
leather, so there are four draws for three articles. These figures refer to
the five-cut source release, before transport optimisations. No gallery or
game screenshot is inferred from a unit test.

A worker-path regression calls the installed Models registry and preview
builder, validates and partitions the resulting model, then uses the exact
retained wardrobe transfer list with a structured clone. For a blue → orange
→ blue shirt, the hashes of all measured geometry arrays and all other
clothing images remain unchanged. Only the shirt image changes and returns
to the first hash. Transferred buffers detach on the sending side, but
subsequent builds still succeed.

| Measurement (bytes) | A | B | A again |
|---|---:|---:|---:|
| Neutral actor reused | no | yes | yes |
| Resident neutral actor | 2,683,152 | 2,683,152 | 2,683,152 |
| Ownership transferred | 5,105,636 | 5,105,636 | 5,105,636 |
| Copied, retained by worker | 1,902,288 | 1,902,288 | 1,902,288 |
| **Receiver backing stores** | **7,007,924** | **7,007,924** | **7,007,924** |
| Of which unique garment geometry | 818,320 | 818,320 | 818,320 |
| Of which RGBA garment maps | 4,194,304 | 4,194,304 | 4,194,304 |

Garment streams total 940,176 bytes when counted once **per draw** rather
than once per unique backing store. The distinction matters for shared
boot buffers. These counts do not measure the JS heap, WebGL driver
allocations, mip chains, wire-protocol descriptor overhead or FPS.

**Known issue:** unchanged geometry and maps still cross the worker boundary.
The neutral body cache is a construction saving only; do not treat this as
incremental recolouring. Changing one opaque 512×512 RGBA map requires only
1,048,576 texel bytes, independent of mesh density.

The separate game projection reached 4,381 appropriately pigmented referenced
vertices in both the driver and passenger meshes at all three geometry levels,
including the first-person partition. This checks the game character data,
not frame time, a real drive, or a live WebGL screenshot.

Reproduction from the repository root:

```sh
npx vitest run tests/unit/ara-game-pigment.test.ts tests/unit/ara-material-budget.test.ts tests/unit/ara-geometry.test.ts --maxWorkers=1 --minWorkers=1
```

Scoped TypeScript passed and Vitest reported 10/10 in this reference run.
The A/B/A test prints the observed data for each future run; the baseline
numbers are evidence, not thresholds to defeat future reductions.


## Wrist registration and live Models verification

The fixed wrist fit measures the same authored skin at Near, Mid and Far,
then applies one shared radial cuff correction. It does not alter garment
slots, source indices, UVs, skin weights, the dress, or body geometry.
The six-body source test again reports an identical outfit signature
across the three representation levels.

The default 512² A/B/A worker packet after this fit has 7,014,260 B of
receiver backing stores, 824,656 B of unique garment geometry and
4,194,304 B of garment maps. The difference from the older reference
above is 6,336 geometry bytes, not a copy for another size or LOD.
The actual driver/passenger integration fixtures observe 4,468/4,453
corrected shirt-colour vertices at all three levels. No live drive or FPS
is implied by those typed-array checks.

Scoped TypeScript and 38 native regression tests passed. The real
[Models browser test](../tests/browser/human-default.spec.ts) additionally
verified the active Human and its starter outfit, clear/restore, and the
deprecated route in Chromium dev. The
[Near/Standard screenshot](../asset-packs/wardrobe/imported/reviews/ara-models-default-near-standard.png)
is from that application; the
[Near/HD garment sheets](../asset-packs/wardrobe/imported/reviews/README.md)
use the fixed native viewer pose. They are not raw renders from Ara's
viewer or a mobility/production performance test.
