# Shared browser rendering projections

[Browser client](../README.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

[Material batching](material-batches.ts) reorders accepted render triangle indices by an
explicit renderer palette. The inverse mapping still resolves a native pick to its original
construction part. Neither world transforms nor the vertex data are changed; physical
contact and World state are owned separately. Each caller supplies its own slot palette
and bounded source range profile (default 128; hall review uses 256). Unknown slots, invalid
coverage and oversized inputs are rejected before allocating an output index buffer.

The [river cottage](previews/cottage.ts) and [two-storey hall](../hall/render.ts) use the
same code with the neutral review palette. [Unit tests](../../../tests/unit/hall-render-packing.test.ts)
exercise index order, independent palettes, and distinct input budgets. The adapter does not
allocate Babylon materials or meshes, own scene/worker lifetime or generate geometry.

[Reference previews](previews/README.md) contain rendering-only projections of verified outputs.
