# Native class resolution

[Generation](../README.md) calls the worker-local resolver. [Registry](registry.ts) indexes independent producers by class once per job, then uses seed-stable rendezvous ranking across compatible producers. An explicit provider is a hard pin. Only a rejected assignment or unsupported candidate permits fallback. The resolver does not know city or room layouts, and cannot issue World writes. [Measured asset results](assets.ts) validate native indexed draws, report the effective controls and measure extents in local metres. A failed attempt returns a typed issue with its occurrence ID, not placeholder geometry.

The separate [sky entry](sky.ts) samples Atmosphere at the requested solar hour (0–24), returns the observer-to-sun direction, daylight factor and sRGB horizon, and imports a native Cosmos observer-relative stellar catalogue only at night. Draw this once per outside view, centered on the camera; never use it as a collision, picking or placement target. Tier 0/1/2 uses 2,200/1,250/640 primary systems before native stellar thinning. No illumination is baked into the scene.

Run the focused [resolver tests](../../../tests/unit/vector-resolver.test.ts) for substitution, exact pins, failed geometry and separate day/night behavior. These are asset and admission checks, not evidence for gameplay, physical placement or mobile cost.

## Worker catalog

The server-only [authoring stock view](authoring-stock.ts) exposes sorted
class and provider metadata from the same registrations. It omits procedural
street graph operations and never constructs an asset. The optional
[world prompt relay](../../../tools/world-prompt/README.md) uses
this view to avoid inventing providers.

`@scenurgy/generation-pack/providers` exports [createResolver, exteriorProviders](index.ts), the typed request/producer interface and assetResult. Pass supplementary offers as an array, or set `{ includeDefaults: false }` to test an entirely different catalog. A request has classId, stable occurrence id, seed, lod 0/1/2, optional providerId, metre maxWidth/maxDepth, context, exact native params and cancellation signal. Provider IDs are pack and leaf separated by a dot. Only compatible providers can substitute. Do not put representation controls (detail, lod, cutaway) in params. The [job-local template cache](cache.ts) coalesces simultaneous equal stock requests with one cancellation owner; it bypasses foreign classes and route graphs. Its LRU charges full backing stores including atlas images, plus keys, controls and surface overhead, up to 16 MiB/256 templates, separately from the rendered scene. Never retain a resolver across jobs.

For shapes with LOD-dependent footprints, declare `Provider.variableFootprint: true`.
Alternatively supply a pure synchronous request predicate when only some
recipes change silhouette. Both building registries use it for an explicit
`interior: true`. This keeps the original build cost for ordinary infill.
The function is part of trusted registration and never a wire field. A placement request with `reserveLods: true` projects the same producer at all three tiers sequentially and reserves their measured union. Only the canonical projection and its original pivot survive, the other meshes are not cached. A 16 MiB aggregate admission cap applies to these three projections. An ordinary render or non-variable producer builds just the requested tier.
For a native tree reservation, the three geometry projections can reuse
the same 256px summer raster through the
[private woodland atlas factory](../../nature/builders/tree/growth/gallery.ts).
It is scoped to the resolver (eight images, at most 2 MiB of cached RGBA),
and every model still receives its own transferable backing. All surface
bytes and the three-tier admission charges remain as before.

- [Buildings](buildings.ts) map `house`, `tavern`, `apartment`, `commercial`, `industrial` and generic `building` to the [native architecture families](../../buildings/README.md). Width/depth in metres and storey counts follow each family’s codec. Generic dimensions use available frontage less clearance for cornices, entries and balconies; measured bounds can still reject the result. Global era, Gothic, royal, cost and sci-fi influences affect independent construction and material controls before authored overrides. A tavern is a domestic exterior with generous porch and entrance; this does not assert a staffed business. Neighbourhood detail is not per-object inspection: tall stock uses native Mid at most, and Far once the block is viewed at medium range. The nominal pivot is the base-plate centre, not a balcony-biased centroid.
- [Vegetation](vegetation.ts) exposes `tree`, `shrub`, `grass`, `rock` and `flower`. The [growth grammar](../../nature/builders/tree/growth/README.md) mixes two variable recipes; the effective seed selects a compatible cohort. Sparse context `warmth` (0 cold, 0.5 normal temperate, 1 hot) changes the fraction of climate specialists. Native growth overrides still apply last, even for an intentionally bare oak or an exotic hybrid. Stem radius admits a rooted tree on slopes without treating the crown as a foundation. Tree tiers 2/3/4 carry a 256px alpha atlas. [Understory](../../nature/builders/understory/README.md) uses tiers 1/2/3. A plant pivot stays at soil level; roots and buried rocks can project below it.
- [Exterior fittings](furnishings.ts) expose native IDs from [streetscape](../../streetscape/README.md) (including `bench` for waiting seats), [public space](../../public-space/README.md), [rural stock](../../rural-stock/README.md), [utilities](../../utilities/README.md) and [transit fixtures](../../transit-fixtures/README.md). Independent wear, polish, arch and emission controls respond only when declared. The 2 × 3 m `entry-apron` uses a native [settlement slab](../../settlement/infrastructure/entry-apron.ts) and [base](../../base/README.md) bevelled nosing. Physical placement remains the caller’s responsibility.

[Catalog tests](../../../tests/unit/vector-catalog.test.ts) project every registered exterior offer at all tiers, compare native surfaces under style changes and check transferred-template recovery. Babylon and page-level evidence belongs to the generator’s integration tests. Per-offer success does not assert that every fixture is appropriate in every scene.

Automatic frontage requests carry an optional [streetside role](streetside.ts):
a local street, avenue, square, rural edge, boarding platform or junction.
It selects a coherent family of materials and dimensions from stock, including
continuous planked benches instead of waiting-room buckets. The role participates
in template identity. Explicit stock parameters win; direct catalog requests
without a street role retain their ordinary preset selection. The urban planner
owns siting and clearance; this adapter only knows how to configure builders.

### Regional panel upkeep

[Panel stock](regional-stock.ts) separates age, refurbishment, deposits and
maintenance in modern Russian walk-ups and lift slabs. A district's budget
affects the likelihood of work, not whether each particular building looks
pristine or neglected. Both inexpensive addresses in good condition and
worn affluent addresses remain possible. Builder defaults and explicit material
pins still apply through the native codec, and neither road wear nor local
wetness is inferred from building maintenance.

The [focused cohort and native construction fixture](../../../tests/integration/vector/russian-panel-upkeep.test.ts)
checks the old non-Russian and non-panel formulas, clean/worn counterexamples
and the physical wall finish with a fixed indexed shell. No new materials,
textures, draw calls, placement rules or façade decorations are added.

### Period restrictions

An isolated catalog is for inspection. A generated exterior instead requests
`createResolver(providers, { domain: "exterior" })`: medieval offers must
explicitly advertise that capability **before** ranking, fallback or pinning.
A technology style bias cannot enable powered fittings. A conflicting exact
component is rejected, not repaired silently. House and rural providers check
their own low-level controls, while the [land survey](../core/era.ts) protects
the entire placement. This is a trusted-provider capability contract, not
geometry recognition for arbitrary third-party assets.

[Timber stock](timber.ts) supplies `merchant-house`, `coaching-inn` and
`market-stall` in a medieval exterior. Its profile is shared by full stock
and horizon massing. Use `timberAccess(params)` for local door, obstruction,
passage and court coordinates. Transform those by the occurrence yaw and
position; the centre of an asymmetric yard is not the front door.

[Regional housing](regional.ts) returns explicitly requested walk-up defaults (`entranceSide: "front"`, `groundShop: "none"`, `interior: false`) in the verified occurrence even though the compact native recipe omits them. Opting into the [physical walk-up](../../russia/khrushchyovka/README.md#physical-interiors) retains its floors at every tier. The [game replay](../../../tests/integration/vector/building-walk.test.ts) uses these native batches.

[Landmarks](landmarks.ts) registers explicit large building pins. Sparse
native decoding, lazy cards and full measured envelopes use the same
worker and placement checks as ordinary street leases. They have no
automatic lot offer. The [arcade replay](../../../tests/integration/vector/building-walk.test.ts)
covers a rejected narrow plot and an occupied stepped parcel at every tier.

`russia.skyscrapers` uses the same commercial pin contract and preserves
the tower's independent programme control. Landmarks whose unique source
buffers alone exceed the page budget fail during resolution. The final page
check remains authoritative for metadata, terrain and neighbouring owners.

A modern church pin may explicitly select [russia.saint-basil](../../russia/saint-basil/README.md#occupied-gallery). No parish chosen by automatic nomination becomes a landmark. The envelope includes the porches and optional detached bell stand.
