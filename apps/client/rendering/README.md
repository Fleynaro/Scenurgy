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

The [fly-through camera](flight/README.md) borrows an existing scene for free movement and inspection. Each renderer resolves a click against its own displayed bindings. The selected surface uses the actual triangle range or thin-instance transform, and leaving flight returns the previous camera and its controls.

For committed asset views, [finish batching](finish-batches.ts) combines local position and normal streams in the compute worker before ownership transfer. Its grouping scope is one owner and one opaque finish. It leaves multi-finish geometry intact, shifts every triangle index and preserves the individual surface ranges for picking. An oversized replacement leaves the original streams intact. The [matrix of numerical cases](../../../tests/unit/finish-batches.test.ts) compares actual reached vertices and normals. The [furniture browser case](../../../tests/browser/furnishing.spec.ts) checks nine native object submeshes for a timber table and four upholstered seats, with over forty separately addressable visible parts. Shadow, backdrop and other passes are counted separately from this measure.

## Adaptive provider levels

The [camera measurement](camera-density.ts) takes the eight rigidly transformed reference corners and the real Babylon view, projection and drawing-buffer viewport. The projected scale bounds each transverse metre. A near-plane intersection demands the finest valid provider level. The [selector](detail-choice.ts) considers the most demanding visible view, promotes above two pixels of estimated deviation and demotes only for a level at or below one pixel that improves at least one cost bound and worsens neither. Compare [1,152 multi-view cases](../../../tests/unit/detail-choice.test.ts) and [geometric rulers](../../../tests/unit/camera-density.test.ts). The current player uses one visible camera.

The [detail stream](detail-stream.ts) owns one outstanding or staged replacement for the group and at most one synchronous mesh installation per camera paint. A camera reversal, changed binding, stale writer or closed display cannot activate a late worker result. The old model stays installed until its replacement succeeds. Repeated failures do not spin while the same demand remains active. The [scheduler tests](../../../tests/unit/detail-stream.test.ts) count live resources, reorder deliveries, invalidate staged input and roll back failed uploads. OpenTelemetry records preparation and swap outcomes. This is a bounded visual path for small rigid assets. There is no time-sliced GPU transfer for city meshes or replacement of physics, optical or fracture state here.

## Covered viewports

The [presentation control](presentation.ts) suspends routine frames per canvas while a modal covers it or the page is hidden. [WorldScreen](../player/WorldScreen.tsx) acquires the hold before the inspector loads and releases it on close or unmount. The engine, resize observer, camera and displayed bindings keep their existing owners. Initial readiness and explicit camera paint barriers can complete under the overlay. Releasing a hold cannot start another loop, reopen a disposed scene or resume a different canvas. See the [lifetime checks](../../../tests/unit/viewport-presentation.test.ts) and the [mobile native draw check](../../../tests/browser/generation-inspector.spec.ts).

[Atmosphere](atmosphere/README.md) projects the installed optical field into an owned scene lease. Its non-pickable screen, solar and lunar lights, fill and visibility fog have no traversal or placement authority.

## Interactive object inspection

The [inspection studio](mechanism-studio.ts) frames the entire certified range
of an isolated object. Its [swept bounds](mechanism-frame.ts) account for
the original starting pose and signed extrema across consecutive slides and
hinges. Camera fitting and physical travel checks share the [SDK stroke
certificate](../../../packages/asset-sdk/rigid-stroke.ts). A part with
overlapping phases, competing owners or non-rigid scaling is refused here,
not silently fitted to its endpoints. The [mesh projection](mechanism-draws.ts) updates transforms on existing
material ranges, without committing any change to the World. The [furniture
editor](../player/capabilities/furniture/README.md) demonstrates both motions.
