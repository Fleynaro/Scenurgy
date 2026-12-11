# Generation input editing

[World host](../README.md) · [Shared admission](../../../packages/contracts/admission/README.md) · [Player entry](../../client/player/README.md)

The [wire reader](wire.ts) preserves exact numeric tokens under bounded JSON pointers for edits to ordinary generation drafts. The [translation host](../director-translation/README.md) uses its projection of editable fields. The projection retains authored roles, shapes, hard/soft constraints, overrides, commitment and local extent; it removes the execution envelope and absolute frame identity.

The [preset codec](preset.ts) exports version 1 of `Scenurgy.GenerationPreset` under `@scenurgy/world-host/generation-presets`. A file carries a catalog digest, setting, effective decimal seed and declarative intent. It retains optional explicit seed and root revision assertions exactly. A World entity pin or a later revision cannot be made portable without changing the author’s requirements and is refused. The codec strictly validates both the source draft and the resulting portable JSON, limits files to 64 KiB, and cannot create a World or restore a checkpoint.

On import, look up the exact local installation against the digest, allocate a fresh root and command ID, then call the record’s `rebind` with independent catalog and generation authority. The shared gateway validates actual scope and symbols in the new frame. A missing installation, extra identity/transport field, malformed or duplicate JSON, incompatible seed, unauthorized extent or unknown term fails before any writer is allocated. See [player integration tests](../../../tests/integration/player/README.md).
