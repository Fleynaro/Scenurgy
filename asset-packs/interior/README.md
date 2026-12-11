# Interior asset pack

[First-party asset packs](../README.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Stage 1 interior operations](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory)

The interior pack owns reusable local construction algorithms for furniture. It exports digest-pinnable catalog metadata and trusted provider links. [JoineryChairProvider](chair/README.md) constructs a legged chair with interchangeable wood or upholstered construction families. [JoineryTableProvider](table/README.md) creates apron or trestle constructions with the same finished tabletop contract. The pack depends only on public SDK and base geometry contracts. Registration, placement, semantic role selection, material realization and World publication belong to their respective engine layers.

The additive 1.1 manifest exposes the table while preserving the exact original chair-only 1.0 manifest for retained recipes. The worker registry selects the available operation links by the verified package digest and catalog. A table needs the catalog declaring its operation.

[Floor placement and measurement](layout/README.md) consumes already bound local envelopes and directed use obligations. It keeps chair/table construction independent from layout and verifies groups without relying on any scene name.

## Model gallery

[Shared controls and finishes](gallery/README.md)

[Chair](chair/gallery.ts) and [table](table/gallery.ts) expose the dimensions from their production codecs, both construction families, wood species, seed and LOD. Each materialized surface retains its construction part and finish. The [gallery entry point](gallery.ts) keeps these examples local to the viewer.

[Worker registrations](worker-assets.ts) pair the exact supported manifest editions with local executable providers for static verification and committed mesh reconstruction. See the [SDK installation contract](../../packages/asset-sdk/README.md).
