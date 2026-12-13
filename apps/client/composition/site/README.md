# Exact Site readers

[Composition parent](../README.md) ? [Settlement Site contract](../../../../asset-packs/settlement/specialists/site/README.md) ? [Stage 1 recovery](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#architecture-recovery-checkpoint--mandatory-before-more-content-integration)

This directory owns the build-time declaration and loading of opt-in, exact-lock Site readers. Start with [siteForLock](../site-installation.ts), used by the [renderer and player](../../player/capabilities/site.player.ts) and [compute receiver](../../compute/site/worker.ts) in their separate realms. Current bundled stock and historical namespace recipes still resolve at that boundary. A packet from the initial protocol without an edition lock resolves only the built-in stock.

Each `*.edition.ts` file default-exports an array of [SiteEditionLink](editions.ts) declarations. A declaration pairs one released catalog digest with a trusted lazy factory that reconstructs the installation from installed pack exports. For example, the [measured walk and signed-road readers](settlement.edition.ts) check different capabilities after linking their pack pins. The common registry verifies the complete result against the declared digest. A new reader supplies another declaration file. A player option, authority to run generation, or permission to install a road's physical bodies requires its own grant.

The build imports declarations only from this directory. Catalog data cannot name modules or initiate a supplier import outside the registry. Duplicate or malformed declarations fail at link time. A request for an unknown digest runs no opt-in loader. Concurrent reads of a known lock share its installation result within one realm. A rejected or mismatched loader remains rejected for that realm. The registry retains at most one promise per declaration, rather than caching arbitrary requests. Physical work and the lifetime of workers, views and journal claims belong to their callers.

The [Connected districts edition](walk-network.edition.ts) additionally registers the
opt-in authoring and worker lock for bounded pedestrian networks. Its writer uses the
ordinary Site coordinator, so the tool adds no additional World publication path.

Run `npx vitest run tests/integration/spatial/road-worker.test.ts tests/integration/spatial/district-cave-worker.test.ts tests/integration/player/course-deployment.test.ts`. These tests cover real packet and cold readback paths at the released locks, distinct player authorities, and an independently linked alternate terrain installation. They also check mismatched or duplicate declarations, unknown locks and lazy loading. This registration layer does not derive a shared semantic or physical dependency graph.

## Reviewed unpainted bearing preflight

[The regional bearing host](regional-bearing.ts) does not install a new edition
or writer. An embedding host that already linked the exact centered-reservation
edition can supply its existing Site Worker and one committed v2 hold.
[Reopening that hold](../settlement-hold.ts) reconstructs the same seeded
decision, the original carrier and the exact complete XZ reservation union.
A camera address, copied intent, altered stock receipt or old logical chart
does not authorize this read.

The supported profile tries a 2–4 m constant-height native strip on the
selected axial spine, within a 64 m local span. The actual indexed soil
roof is split between its original page owners at station centres, which
are **not** the held cell boundaries. World endpoints use exact signed
millimetres; subtraction precedes conversion to native floats. Only 2–4
incident signed pages can be requested, under the reviewed sample, page
and byte limits. A cached source miss uses the existing bounded cold
binding. The host rebuilds and compares the actual original near page
before interpreting its opaque and contact ranges. Both complete soil
streams must bear the requested plane; actual Routes near/far top and
bottom are independently checked in capped subrectangles. A real
nonlevel triangle on an otherwise complete retained patch is
`NeedsEarthworks`; absent context, foreign faces, insufficient budget
and unrelated obstruction are distinct refusals. No flattener or
alternative collision shape substitutes for the land.

[The two-region test](../../../../tests/integration/settlement/site-regional-bearing.test.ts)
reopens the result from a cold journal and verifies native Havok rays
on both sides of the boundary. The 52 m and 58.5 m strips sit at
6,772 km and 7,723 km from the origin; each reads only two original
pages (40,552 bytes) and samples 512 scoped terrain stations.
This is a *non-publishing* construction
preflight. Lots remain reserved, not built. Neither the new strip's
ends nor a privately chosen lot frontage become authenticated access
ports. Real settlement publication needs an atomic checked terrain/road
ownership and frontage update under ordinary World generation; notably,
a nonlevel parcel needs a shared cut-and-fill replacement before its
old and new native contacts can coexist. The ordinary Player and
streaming field are unchanged.
