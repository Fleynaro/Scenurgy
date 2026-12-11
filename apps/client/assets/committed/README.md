# Committed asset jobs

[Parent overview](../README.md)

Owns static-asset preparation and worker-side durable recipe rematerialization. Native render surfaces are installed separately, and the journal retains evidence rather than worker or GPU handles.

**Entry point:** [static-asset-client.ts](static-asset-client.ts). See the static-generation and cold checkpoint probes; registry links remain in the worker boundary.

[Floor proposals](floor-work.ts) transfer a bounded 32 KiB plan to the same persistent pool. The decoder correlates the exact hash and W3C parent, checks all requested keys and validates rigid poses. A separate static measurement job still has to rebuild each instance at the proposed pose. See [transport tests](../../../../tests/unit/floor-work.test.ts).

For an existing owner the [protocol](static-asset-protocol.ts) can carry an exact retained recipe. The [worker](static-asset-worker.ts) checks the catalog and provider, opens the selected output and validates the sealed recipe through the registry before rebuilding. The original builder inputs need not be reconstructible. The input digest covers the optional recipe. Fresh probes still prepare from the selected parameters.
