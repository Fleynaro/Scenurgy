# Canonical values

[Parent module and public entry](../README.md)

Defines bounded canonical encoding, deterministic seeds, identity, decimals and unit conversion. These primitives have no dependency on the client or World implementation.

**Start here:** [canonical.ts](canonical.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

The [unit registry](units.ts) supplies canonical-first unit choices for an operand dimension; the structured editor and semantic validator use the same conversion definitions. Text fields retain the source decimal until normalization.

[Canonical encoding cost survey](../../../tools/fence-survey/README.md) checks UTF-8 byte limits, canonical identities and generated page parity against a pinned writer.
