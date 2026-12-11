# Durable history and journal

[Parent module and public entry](../README.md)

Owns exact-revision transaction publication, deduplicated receipts, replay and pin checks. The same journal receives authorized proposals from any installed provider.

**Start here:** [journal.ts](journal.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.
