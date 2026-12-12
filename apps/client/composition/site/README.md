# Exact Site readers

[Composition parent](../README.md) ? [Settlement Site contract](../../../../asset-packs/settlement/specialists/site/README.md) ? [Stage 1 recovery](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#architecture-recovery-checkpoint--mandatory-before-more-content-integration)

This directory owns the build-time declaration and loading of opt-in, exact-lock Site readers. Start with [siteForLock](../site-installation.ts), used by the [renderer and player](../../player/capabilities/site.player.ts) and [compute receiver](../../compute/site/worker.ts) in their separate realms. Current bundled stock and historical namespace recipes still resolve at that boundary. A packet from the initial protocol without an edition lock resolves only the built-in stock.

Each `*.edition.ts` file default-exports an array of [SiteEditionLink](editions.ts) declarations. A declaration pairs one released catalog digest with a trusted lazy factory that reconstructs the installation from installed pack exports. For example, the [measured walk and signed-road readers](settlement.edition.ts) check different capabilities after linking their pack pins. The common registry verifies the complete result against the declared digest. A new reader supplies another declaration file. A player option, authority to run generation, or permission to install a road's physical bodies requires its own grant.

The build imports declarations only from this directory. Catalog data cannot name modules or initiate a supplier import outside the registry. Duplicate or malformed declarations fail at link time. A request for an unknown digest runs no opt-in loader. Concurrent reads of a known lock share its installation result within one realm. A rejected or mismatched loader remains rejected for that realm. The registry retains at most one promise per declaration, rather than caching arbitrary requests. Physical work and the lifetime of workers, views and journal claims belong to their callers.

The [Connected districts edition](walk-network.edition.ts) additionally registers the
opt-in authoring and worker lock for bounded pedestrian networks. Its writer uses the
ordinary Site coordinator, so the tool adds no additional World publication path.

Run `npx vitest run tests/integration/spatial/road-worker.test.ts tests/integration/spatial/district-cave-worker.test.ts tests/integration/player/course-deployment.test.ts`. These tests cover real packet and cold readback paths at the released locks, distinct player authorities, and an independently linked alternate terrain installation. They also check mismatched or duplicate declarations, unknown locks and lazy loading. This registration layer does not derive a shared semantic or physical dependency graph.
