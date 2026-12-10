# Applications

[Root](../README.md) · [Architecture](../docs/IMPLEMENTATION_PLAN.md)

Applications compose engine packages at runtime and own presentation lifecycle. The [client](client/README.md) currently owns only the T01 browser probe. Studio and director server are planned separately; no application owns durable World state yet.

The [Studio](studio/README.md) has a distinct entry, with a lazy isolated reference preview. The [player shell](client/README.md) owns only menu navigation and cosmetic preferences at this checkpoint.
