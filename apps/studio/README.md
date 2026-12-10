# Scenurgy Studio — T01u entry

[Applications](../README.md) · [GUI plan](../../docs/GUI_PLAN.md)

The independent HTML entry [studio.html](../client/studio.html) and [bootstrap](main.ts) expose a developer-only reference lab. Vite builds it separately from the player entry. The player shell never imports Studio. An explicit button lazily loads the existing reference probe, with one Babylon engine, no authoritative World and an explicit release action. The prototype is single-use per page; reusable preview leases, multiple previews, builder forms, and theme packs are not implemented. Shared neutral CSS tokens avoid copying widget styles. Open /studio.html on the dev or production preview server. [Browser cases](../../tests/browser/shell.spec.ts) verify isolation, real preview start and resource release. No additional content provider or runtime permission is implied by access to this page.

The [entry bridge](../client/studio-entry.ts) resolves Studio modules through Vite's workspace module resolver rather than a browser-relative URL outside the client root.

Both actual Studio preview cases passed and screenshots were inspected on the [verified candidate](../../docs/STAGE_1_IMPLEMENTATION_STATUS.md#verified-code-candidate-9f2f583--gui-otlp-and-deterministic-contracts). The one-shot preview contract is intentionally narrower than the future reusable one-engine composition service.
