# Scenurgy Studio

[Applications](../README.md) · [GUI plan](../../docs/GUI_PLAN.md)

The independent HTML entry [studio.html](../client/studio.html) and [bootstrap](main.ts) expose a developer-only lab. Vite builds it separately from the player entry. The player shell has no Studio dependency. The default physics reference still opens lazily with one Babylon engine and explicit release. [Browser shell cases](../../tests/browser/shell.spec.ts) verify that cold isolation and lifecycle.

The [entry bridge](../client/studio-entry.ts) resolves Studio modules through Vite's workspace module resolver rather than a browser-relative URL outside the client root.

Open `/studio.html`, choose **Joinery chair**, **Joinery table** or **Atlas courier**, select the supported construction or livery and geometry level, then open the isolated preview. [The asset controller](asset-preview.ts) owns one worker lease and one renderer at a time. It releases both before the controls reopen. **Camera view** selects a canonical orthographic side or perspective. **Measure probe** reports the active resource counts. The preview uses the pinned workshop or Atlas context and does not commit World facts. For the complete catalog, follow the [Asset Browser](../client/gallery/README.md) link. This opens the pack-driven inspector separately from the Studio fixtures.

The [chair browser fixture](../../tests/browser/chair.spec.ts) measures the emitted output, captures each canonical view, checks the far level against its original recipe and opens/releases successive scenes through the real Studio controls. See the [visual review](../../docs/STAGE_1_IMPLEMENTATION_STATUS.md#t05-real-chair-preview-and-visual-review) for seeded capture evidence and current limitations.

Click a visible surface to inspect the triangle hit, semantic part type, material slot, ancestry and exported ports in **Probe diagnostics**. A background click reports the miss. **Measure probe** returns the same output to resource counters. The front-view fixture checks both seats and compares the near and far upholstered identities.
