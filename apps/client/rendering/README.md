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

[Static surface inspection](static-surfaces/README.md) uploads independently accepted, bounded finite SDK triangle surfaces to an owned Babylon orbit viewport. It supports both translated tile-local geometry and frame-local volumes without acquiring World authority or guessing at traversal.

For committed asset views, [finish batching](finish-batches.ts) combines local position and normal streams in the compute worker before ownership transfer. Its grouping scope is one owner and one opaque finish. It leaves multi-finish geometry intact, shifts every triangle index and preserves the individual surface ranges for picking. An oversized replacement leaves the original streams intact. The [matrix of numerical cases](../../../tests/unit/finish-batches.test.ts) compares actual reached vertices and normals. The [furniture browser case](../../../tests/browser/furnishing.spec.ts) checks nine native object submeshes for a timber table and four upholstered seats, with over forty separately addressable visible parts. Shadow, backdrop and other passes are counted separately from this measure.
