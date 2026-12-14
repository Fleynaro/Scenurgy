# Bounded vegetation distribution

[Nature pack](../README.md) · [Vector World design](../../../docs/VECTOR_WORLD_GENERATION_PLAN.md) · [Sparse grid](../../../packages/contracts/spatial/surface-grid.ts)

![Individually placed evergreen prototypes on relief](vegetation-scatter.jpg)

Gallery `/models.html?model=nature%2Fvegetation-scatter`, first preset, perspective, Day light, grid off. Chromium/SwiftShader **Save PNG**, centre crop to JPEG (1,064 triangles). This is the intentionally coarse placement study; it does not use the [branching tree](../builders/tree/growth/README.md).

[VegetationDistribution](distribution.ts) is a pure worker-local proposal kernel. Prepare a [recipe](contract.ts) with the stored seed, coordinate frame, distribution feature key, integer-mm trunk radius range, minimum centre spacing and maximum centre slope (rise/run in parts per thousand). Pass a **finalized**, immutable ground projection to `distribute(owner, ground)`. That projection supplies 0–64 attempts per source cell, supported centre height in mm and slope, and explicit eligibility for the entire closed trunk disc (water, reserved footprints, road clearance). An unavailable read raises `VegetationContextMissing` with its address: an unloaded adjacent chunk is **not** dry or empty. The supplied SHA-256 pin must cover even negative spatial reads; this kernel cannot certify an untrusted adapter or a stale World revision.

The candidate stream is the first four big-endian bytes of Scenurgy's seed digest with version `nature:vegetation-scatter/v1`, purpose `candidate`, candidate `surface-grid`. Fold the signed int32 X, signed int32 Z and zero-based ordinal, in order, each by XOR then Murmur3 finalizer. Finalize that word XOR lane 0, 1, 2, 3 for priority, X, Z and radius respectively. X/Z are whole metres indexed in the half-open 64 m tile; radius is inclusive integer mm. Scale each unsigned draw as `floor((u/2^32) × count)`. SHA-256 of the version/grid/frame/feature addresses the distribution; signed owner and ordinal address the site. Never use the 32-bit priority as an ID.

V1 admits centre spacing ≤64 m and radii ≤32 m. Therefore **all** competing sites are inside the owner's 3×3 neighborhood; no region scan, cache, mutable random cursor or neighbor realization is necessary. Test each owned eligible raw site against every eligible raw competitor. A closer site wins by (unsigned priority, signed cell X, signed cell Z, ordinal). The forbidden distance is strictly below max(minimum spacing, sum of radii); tangent pairs are allowed. Even a losing competitor can suppress another site. Surface edits re-filter existing sites without reshuffling their keys. LOD does not enter the contract.

With 64 attempts in every cell the maximum is 576 ground samples, 64 output records and 36,864 comparisons. Lower host caps refuse the whole job without truncating. The worker can pass one parented OpenTelemetry observation for aggregate attempts, environmental rejections, comparisons, emitted count and terminal classification. No Babylon objects, instance buffer, durable trees, canopy-count guarantees, rendering, real-time worker scheduling or mobile performance claims.

[ReliefVegetationGround](relief-ground.ts) is the first concrete read projection for a bounded, explicitly final [relief](../terrain/README.md). Supply inclusive minimum/maximum source cells, uniform attempts per cell and the **complete** set (0–64) of closed `Wet`/`Protected` rectangles in frame mm. It detaches and canonicalizes those inputs before hashing them with the terrain pin. Closed disc/rectangle testing excludes tangent trunks; a footprint partially outside the known window yields unknown. The terrain itself supplies the 1 m gradient halo. The sampler takes five height reads on supported ground and at most 64 rectangle checks per trial; centre slope is conservatively rounded up. This adapter does not derive water or roads, apply pending terrain edits, infer missing clearance data, or certify whole-root support. A different finalized surface may implement the same ground port.

[Ground integration](../../../tests/integration/nature/vegetation-ground.test.ts) reads heights and slopes back from real emitted terrain vertices/normals, verifies coarse mesh realization does not change sites, and exercises wet versus protected rectangles, exact tangency and negative pin changes. Run `npm exec vitest run tests/integration/nature/vegetation-ground.test.ts`.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Vegetation distribution · Open parkland**

![Vegetation distribution, Open parkland, rendered in the asset inspector](../previews/hd/vegetation-scatter.jpg)
