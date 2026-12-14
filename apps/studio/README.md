# Scenurgy Studio

[Applications](../README.md) · [GUI plan](../../docs/GUI_PLAN.md)

The independent HTML entry [studio.html](../client/studio.html) and [bootstrap](main.ts) expose a developer-only lab. Vite builds it separately from the player entry. The player shell has no Studio dependency. The default physics reference still opens lazily with one Babylon engine and explicit release. [Browser shell cases](../../tests/browser/shell.spec.ts) verify that cold isolation and lifecycle.

The [entry bridge](../client/studio-entry.ts) resolves Studio modules through Vite's workspace module resolver rather than a browser-relative URL outside the client root.

Open /studio.html and choose **Spindle dining chair** or **Extension dining table**. Select an editable example and geometry level, then open the isolated preview. [The asset controller](asset-preview.ts) owns one worker lease and one renderer at a time. It releases both before the controls reopen. Camera view selects canonical orthographic sides or perspective. Measure probe reports active resources. The [worker adapter](../client/assets/preview/asset-preview-worker.ts) links the exact Furniture edition in its workshop context. It does not commit World facts.

The [chair browser fixture](../../tests/browser/chair.spec.ts) and [table fixture](../../tests/browser/table.spec.ts) measure the actual geometry, capture each canonical view and compare Far to the identical prepared recipe. For full customisation, procedural detail and the complete catalogue, open the [Asset Browser](../client/gallery/README.md).

Click a visible surface to inspect the triangle hit, semantic part type, material slot, ancestry and exported ports in **Probe diagnostics**. A background click reports the miss. **Measure probe** returns the same output to resource counters. The front-view fixture checks both seats and compares the near and far upholstered identities.
