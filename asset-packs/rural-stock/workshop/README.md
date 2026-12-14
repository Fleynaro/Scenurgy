# Rural stock workshop

[Pack entry and scope](../README.md) · [Builder gates](../../AGENTS.md) · [Public SDK](../../../packages/asset-sdk/README.md) · [Contract tests](../../../tests/integration/assets/rural-stock.test.ts)

These helpers are pack-private. They serve the same stateless [registrations](../index.ts) in the Models worker and in direct SDK calls. A builder measures one admitted object without access to the current example name or surrounding scene.

1. [Settings](settings.ts) supplies field declarations, material choices and occurrence-based sampling. Colour is independent of the material substrate. Wood and fibres receive optional close-range relief. Examples enter the same field codec as direct inputs.
2. [Provider](provider.ts) wraps each stateless builder in a checked SDK operation. Prepare resolves sparse settings, measures all features and seals the resulting construction. Build validates a complete saved field set and recreates the sealed construction at the current pin. Both digest and content must match. Abort observations guard both operations and the member loop. Host diagnostics are optional and may not alter results.
3. [Assembly](assembly.ts) records parts, support bearings, optional datums and surface roles. Every physical owner has one oriented local frame. A conservative box uses the larger of the two cross-sections. Asset-space bounds sum each axis projection separately to avoid cancellation at a diagonal. Contact points remain on the queried geometry, not on a global base slab.
4. [Stock](stock.ts) sweeps a dressed rectangle or elliptical section along local +Y. The width and thickness can taper independently. [Wedges](wedges.ts) uses those tapers to build annular sectors: opposite ends subtend the same angle, leaving the centre genuinely open whether the ring lies on the ground or stands on edge. This one construction serves both masonry and wheel rims.

## Complexity and boundaries

The Models adapter asks the same checked measurement and projection passes
for articulated stock. This lets moving wheel treads stay within their rolling
circle while keeping the parked construction and its published recipe intact.
Only the preview uses this distinction; the host still owns root translation.

Construction stores O(members) numeric descriptors plus stable LOD references. The exact triangle count of a member with n angular sectors is 4n: two sides and two cap triangles per sector. Each typed batch owns positions, normals and a 16- or 32-bit index buffer. The conservative byte cap charges 24 bytes for each of 6n+2 vertices and 12 bytes per indexed triangle. Members are grouped by finish with contiguous semantic index ranges, not one draw per object part. Build time and transient storage are linear in emitted sectors and construction metadata. No cached arrays are shared between requests.

Large turned pieces use 24/12/8 sectors. Stock below 75 mm and dressed boards use 12/8/4; the latter reduce two-cut arrises to chamfers and then to straight corners. The smaller profile avoids a full 24-segment tube for every wire of a dense two-face trellis. Omitted details have a conservative whole-envelope deviation bound, not a fictitious screen-error guarantee. Prepared support, attachments, collision and part identity remain unchanged. The Gallery uses the standard 50,000-triangle, 8 MiB lease; the tests also exercise under-budget refusal, degenerate settings and altered restore data. No browser state, random clock, global geometry cache or World writer enters the workshop.
