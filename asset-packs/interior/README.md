# Interior asset pack

[First-party asset packs](../README.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Stage 1 interior operations](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#starter-builder-catalog-mandatory)

The interior pack owns reusable local construction algorithms for furniture. It exports digest-pinnable catalog metadata and a trusted provider link. [JoineryChairProvider](chair/README.md) constructs a legged chair with interchangeable wood or upholstered construction families. The pack depends only on public SDK and base geometry contracts. Registration, placement, semantic role selection, material realization and World publication belong to their respective engine layers.
