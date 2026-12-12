# Committed asset jobs

[Parent overview](../README.md)

Owns static-asset preparation and worker-side durable recipe rematerialization. Native render surfaces are installed separately, and the journal retains evidence rather than worker or GPU handles.

**Entry point:** [static-asset-client.ts](static-asset-client.ts). See the static-generation and cold checkpoint probes; registry links remain in the worker boundary.

[Floor proposals](floor-work.ts) transfer a bounded 32 KiB plan to the same persistent pool. The decoder correlates the exact hash and W3C parent, checks all requested keys and validates rigid poses. A separate static measurement job still has to rebuild each instance at the proposed pose. See [transport tests](../../../../tests/unit/floor-work.test.ts).

For an existing owner the [protocol](static-asset-protocol.ts) can carry an exact retained recipe. The [worker](static-asset-worker.ts) checks the catalog and provider, opens the selected output and validates the sealed recipe through the registry before rebuilding. The original builder inputs need not be reconstructible. The input digest covers the optional recipe. Fresh probes still prepare from the selected parameters.

A fresh selected provider must first pass its optional SDK `plan`.
These static trials admit explicit `Witness(null)` prerequisite
approval, then prepare and measure geometry under the same token,
scope, dependency fingerprint and resource allowance. Providers
without a plan follow the original path. This worker cannot bind a
construction envelope, hints, shared domains or a new dependency
request, so it leaves those results unknown rather than discarding
them and preparing anyway. Proofs with unchecked assumptions do not
become cuts. Known budget and unsupported classifications survive.
A committed recipe never reruns planning. The [live independent fixture](../../../../tests/integration/generation/furnishing-provider-plan.test.ts)
checks detached work, refusal atomicity, payload-free approval,
unchanged worker evidence and checkpoints, cancellation, and strict
cold reconstruction from the committed recipe.

The [worker registry](worker-asset-registry.ts) and [bundled installation](installed-packs.ts) use the [installed manifests](../../composition/installed-packs.ts) in `asset-packs/*/manifest.ts`. Their `assets()` hooks supply trusted worker contributions for both measurement and visual rebuild. Each current or retained edition supplies an exact manifest and operation factories. The worker matches namespace, version and digest to the verified catalog before linking any factory. A matching name with different bytes stays unlinked. Duplicate matching editions are rejected. Standalone hosts can supply the same local pack table directly. A job contains only data and digests. [Worker-path regressions](../../../../tests/integration/generation/furnishing-evidence.test.ts) use an independent pack with a restricted work surface and rematerialize its actual committed geometry.

The [Star Wars registration](../../../../asset-packs/star-wars/worker-assets.ts) exposes metadata with a deferred link. Geometry loads only after the version and digest match. A worker checks the cancellation fence again after the asynchronous import. An unrelated catalog never needs a dispatcher branch for this setting.

[Committed view receipt](../../world/world-asset-view.ts) independently compares
the transferred render ranges and part/port metadata with the original World
construction before accepting GPU input. A syntactically valid different
appearance, part or port cannot borrow the original recipe digest. The
[public generation and cold-view test](../../../../tests/integration/generation/furnishing-evidence.test.ts)
publishes stock from an independent pack, checks near and far draw buffers,
and alters only the transferred attribution while keeping those buffers and the
committed lock unchanged. No visual result grants collision authority.
