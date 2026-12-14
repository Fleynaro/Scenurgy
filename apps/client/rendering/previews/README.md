# Reference preview projections

[Rendering](../README.md) · [Browser client](../../README.md)

Preview-specific drawing and disposal, without World authoring or geometric placement.
[The cottage projection](cottage.ts) uploads already verified terrain, water, support and shell
buffers; [batching](cottage-batches.ts) groups those supplied parts without editing the physical
witness. A failed preview never changes accepted World state. The
[Playwright reference](../../../../tests/browser/river-house-review.spec.ts) reads the historical
World through the headless host before rendering and checks native picks and disposal.
