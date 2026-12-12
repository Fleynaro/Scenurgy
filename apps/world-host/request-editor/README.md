# Generation input editing

[World host](../README.md) · [Shared admission](../../../packages/contracts/admission/README.md) · [Player entry](../../client/player/README.md)

The [wire reader](wire.ts) preserves exact numeric tokens under bounded JSON pointers for edits to ordinary generation drafts. The [translation host](../director-translation/README.md) uses its projection of editable fields. The projection retains authored roles, shapes, hard/soft constraints, overrides, commitment and local extent; it removes the execution envelope and absolute frame identity.

The [preset codec](preset.ts) exports version 1 of `Scenurgy.GenerationPreset` under `@scenurgy/world-host/generation-presets`. A file carries a catalog digest, setting, effective decimal seed and declarative intent. It retains optional explicit seed and root revision assertions exactly. A World entity pin or a later revision cannot be made portable without changing the author’s requirements and is refused. The codec strictly validates both the source draft and the resulting portable JSON, limits files to 64 KiB, and cannot create a World or restore a checkpoint.

On import, look up the exact local installation against the digest, allocate a fresh root and command ID, then call the record’s `rebind` with independent catalog and generation authority. The shared gateway validates actual scope and symbols in the new frame. A missing installation, extra identity/transport field, malformed or duplicate JSON, incompatible seed, unauthorized extent or unknown term fails before any writer is allocated. See [player integration tests](../../../tests/integration/player/README.md).

The [requirement editor](requirements.ts) opens an admitted draft without a writer. It discovers eligible predicate operations through bounded, cursor-fenced public catalog pages and exports their actual call grammars. The [operand adapter](operands.ts) derives selector candidates from request-local roles and typed shapes. Numeric widgets use the unit registry and keep original decimal tokens. Exact advanced expressions survive a round trip, and unrelated rows, commitments and scope remain unchanged. Adding or replacing a row strictly parses each operand before joining it, then re-admits the complete candidate. Admission says nothing about downstream geometric feasibility. The operation observes the shared telemetry facade without recording input.

Role edits use the admitted frame and its setting-scoped type discovery. New
roles request fresh entities. Renaming and removing roles re-admits the complete
envelope with the original grant. Any dangling reference rejects the edit,
including references outside ordinary constraint rows. Reassign references
explicitly before removing or renaming their target.

The [linked requirements adapter](linked.ts) partitions a previously admitted command by the geometry and requirement IDs actually produced by an installed form. It keeps additional terms, geometry, rules, overrides and contexts with their original decimal tokens. A candidate is not sufficient proof: the [site presentation](../../client/player/capabilities/site.player.ts) compiles the candidate, rejoins, re-admits and compares the complete hash with the original. New submissions only take execution identity, scope, seed and catalog from an independently granted fresh draft. Name collisions and binding a retained positional shape to a different role are rejected rather than silently reinterpreted. See [joint map + structured editing tests](../../../tests/integration/player/site-sketch.test.ts).
