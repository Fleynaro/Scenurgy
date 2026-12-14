# What the bank-to-bank route actually proves

[Shared spatial surveys](../../../packages/generation/spatial/routes/README.md) · [T08 and its limits](../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md)

[`verifyCrossingRoute`](route.ts) consumes the supplied final indexed render **and** contact
buffers for each of two streets and the bridge. The [finite profile](../../../asset-packs/settlement/specialists/circulation/route-contract.ts) specifies
which volumes must be supported; it is not itself evidence. Local units are half-millimetres
relative to the west joint at finished grade. The water's X/Z are addressed *separately* by its
signed 64 m cell. The ground specialist remains responsible for verifying wet and dry terrain.

- [Support and clearance](../../../asset-packs/settlement/specialists/circulation/route-support.ts): each owner's outward, upward triangles must cover its
  whole 3 m wide rectangle, including both ends, exactly at grade. The intervals are 1.5 m, 28 m
  and 6 m; no owner may overlap the other's interval or fill its holes. Both dry bearing solids,
  the slab and each street must have all six correctly oriented faces, not just an outline. An
  exact triangle/prism check rejects objects in the joined 3 m × 1.8 m air space, including thin
  caps at a seam. Tangency to the sole, side or head boundary is permitted.
- [Wet join](../../../asset-packs/settlement/specialists/circulation/route-water.ts): bind the separately verified footprint to the actual water frame,
  indices and entire inclined water sheet. Its positive-width projection must cross both shoulders,
  and clear the **closed** footprints of both bearings. No deep geometry may be smuggled under
  the water as a third pier. The highest vertex of every water triangle whose extent reaches
  the corridor must be below the allowed girder underside. This conservative upper bound can
  refuse a future steep river with otherwise sufficient local headroom; it does not invent success.
- Limits: both physical streams are separate; there is no claim of structural strength, a playable
  character controller, water navigation, demand-loaded residency or global world feasibility.
  Budget and malformed responses are not proofs of impossibility. One optional OpenTelemetry span
  reports the finite terminal class; off-line monitoring cannot change the caller's result.

Run `npx vitest run tests/integration/crossing/crossing-route.test.ts` for independent, differently
triangulated structures, nonzero signed water cells, a missing shoulder, overlapping seams, a
single raised street, a false footprint, a submerged pier, an off-centre barrier and cancellation.
