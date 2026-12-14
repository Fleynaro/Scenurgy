# Protocol and queries

[Parent module and public entry](../README.md)

Owns World command/read authorization and bounded query indexes. A request or observation is not itself a committed event.

**Start here:** [protocol.ts](protocol.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

A long-lived protocol can use a host-installed synchronous visibility policy when a new commit changes the readable set. The policy sees the exact immutable snapshot and returns replacement entity, subject and direct membership lists. World, timeline, continuity and setting remain bound to the original grant. The request supplies no visibility input. Existing callers retain the static read lists. See the [floor membership policy](../../../asset-packs/interior/specialists/furnishing/membership.ts) and [live/cold query cases](../../../tests/integration/generation/furnishing.test.ts).
