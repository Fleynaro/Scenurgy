# Shared contracts — initial deterministic codec

[Packages](../README.md) · [Stage 1 T02](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#9-implementation-order)

The public [entry](index.ts) owns schema-agnostic canonical encoding, bounded JSON admission, classified [boundary faults](fault.ts), and [World seed normalization and keyed digest derivation](seed.ts). It contains no Babylon, World mutation, catalog, solver or asset-provider dependencies. Use the same functions in Node, browser and workers.

[Canonical codec](canonical.ts) sorts plain-object keys by UTF-16 code units, preserves ordered arrays, encodes finite JSON numbers with ECMAScript rules (negative zero becomes zero) and hashes UTF-8 with SHA-256. It rejects non-JSON values, accessors, cycles, sparse arrays, nonplain objects and resource-budget violations; no toJSON callbacks execute. The writer accounts for output bytes, depth, nodes, fields and array lengths, with initial host-configurable limits and a defensive depth ceiling. These are boundary controls, not limits on the eventual World or solver. Native JSON.parse does not detect duplicate member names; the full strict public gateway decoder, schema-aware units/sets/aliases and catalog lock validation are pending T02 requirements. Do not treat this codec as complete director validation.

The World seed is canonical nonnegative decimal text. Safe integer shorthand normalizes exactly; new-world entropy is 128-bit big-endian. The host must persist the seed once. A versioned tuple of World seed, logical feature, provider version, purpose and candidate yields a full SHA-256 digest. Worker, writer and camera IDs never enter that tuple. Packs own separately pinned dense sampler algorithms. No entity ID allocator, immutable World head or command gateway is implemented in this slice.

[Unit tests](../../tests/unit/contracts.test.ts) compare to an independent Node SHA-256 oracle and boundary vectors. [Properties](../../tests/property/contracts.test.ts) check order invariance and seed shorthand. Run npm run test:unit and npm run test:property. Browser-worker vector parity and full G01 gateway fixtures remain pending.
