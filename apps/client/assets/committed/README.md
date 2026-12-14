# Committed asset projection

[Parent overview](../README.md) · [Browser World API](../../world/README.md)

[The view worker](asset-view-worker.ts) rebuilds one representation of an
already accepted exact asset recipe. It does not rerun placement, prepare an
asset or publish a World event. It consumes an explicit level, authorized
setting, exact recipe and independent worker dispatch token, returns
transferred geometry under the preview budget and keeps the recipe identity
with the result.

[The wire decoder](asset-view-protocol.ts) validates the owned UTF-8 packet
and its job fence. [Worker catalog](worker-catalog.ts) loads the exact pinned
manifest bytes and rejects a differing catalog lock. The
[asset registry linker](worker-asset-registry.ts) accepts executable
provider bindings only when their own artifact digest, version and IDs are
part of that verified catalog. An injectable registry is trusted host code,
not a URL or executable request field. Studio shares the linker with its
own isolated preview and never supplies a committed journal.

[The view receiver](../../world/world-asset-view.ts) checks the current
binding, writer and revision before and after loading and rejects foreign
surface attribution. Pass its validated output to the shared
[renderer](../../rendering/committed-view.ts); release its display lease
before disposing the renderer. No preview can create, replace or resurrect
a durable asset.
