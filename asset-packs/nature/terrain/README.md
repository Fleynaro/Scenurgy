# Frame-local terrain relief

[Nature pack](../README.md) · [Stage 1 base surface](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#relief-watersheds-and-surface-composition) · [Seed contracts](../../../packages/contracts/README.md)

![Shaded relief sample with a crest behind the hollow](relief-tile.jpg)

Gallery `/models.html?model=nature%2Frelief-tile`, first preset, perspective, Day light, grid off. Chromium/SwiftShader **Save PNG**, centre crop to JPEG (2,424 triangles).

[ReliefSampler](relief.ts) prepares a pinned seed, frame, stable relative feature key, datum and zero to eight ordered bands. Each band contributes a centred smooth value or a positive ridge to the datum. Zero bands is a genuinely flat valid surface. All elevations are in integer millimetres; the input sample lattice uses signed whole metres. Its ±4,000 m vertical envelope keeps subsequent local float-buffer coordinates within half a millimetre. Decode or edit constraints before sampling, never derive the seed from a job, cell or writer ID.

The mixer reads the first four SHA-256 digest bytes big-endian. It folds the band index and the low and high two's-complement 32-bit words of signed X and Z lattice indices, in that order, then divides the unsigned result by 2^32. It is a dense visual draw, not an entity identifier. Interpolate corner draws with cubic smoothstep on each axis; ridge mode uses 1 − |2n − 1|. Sum in declared order and round the final height once, ties towards positive infinity. The receipt digest also binds the frame and precise parameters; the draw seed does not change merely because the frame instance or datum changes. Tests pin known positive/negative-coordinate heights and compare flat relief, translations of the datum and seed variation. Run `npm exec vitest run tests/unit/relief.test.ts`.

Sampling one point costs four corner hashes per band with constant temporary storage. This module does not claim downhill drainage, terrain cuts, visual quality or release evidence.

[TerrainTileBuilder](../builders/tile.ts) emits a transferable right-handed SDK triangle batch for one framed cell. Supply a prepared sampler, signed cell and 4, 8, 16, 32 or 64 interior subdivisions. Exterior edges always contain every metre vertex; coarse perimeter quads fan to those vertices while interior quads use two triangles. Normals use the same fixed one-metre halo in sampler coordinates on both sides. The packed XZ geometry is tile-relative; translate by 64 × cell index in the frame **before** applying a nearby presentation origin. Adjacent output therefore needs neither generated neighbors nor skirts. Vertex/index counts, actual typed-array bytes and band-evaluation ceilings are checked before allocation. The host can attach one OTel operation per tile and transfer the buffers once. `terrainEdgeProfile` reads millimetre ordinates on the actual emitted edge; pass them to [T06 boundary preparation](../../../packages/generation/spatial/surface-boundary.ts) when a plan owner needs a versioned seam snapshot.

[Terrain seams](../../../tests/integration/nature/terrain-seams.test.ts) decode actual indices, triangle winding, edge incidence, flat-area coverage, near/far edge normals and a shared profile digest. Run `npm exec vitest run tests/integration/nature/terrain-seams.test.ts`. This is base geometry only; package registration, hydrology, biome edits, collision, worker scheduling, renderer activation and physical-device checks are separate.

The builder also accepts a structural `TerrainHeightSource` with a durable frame, immutable digest, bounded cost and integer-millimetre samples (including its normal halo). Costs must be nonnegative integers; zero designates genuinely constant elevation. The [terraced river section](../../settlement/reference-surveys/terraced-reach.ts) uses this port to produce actual indexed bed and bank faces. Its surveyed ground is only the closed interior crop where both native triangles in every 4 m cell have been verified, not the subdivided perimeter.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Relief tile · Grassland folds**

![Relief tile, Grassland folds, rendered in the asset inspector](../previews/hd/relief-tile.jpg)
