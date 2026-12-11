# Committed asset jobs

[Parent overview](../README.md)

Owns static-asset preparation and worker-side durable recipe rematerialization. Native render surfaces are installed separately, and the journal retains evidence rather than worker or GPU handles.

**Entry point:** [static-asset-client.ts](static-asset-client.ts). See the static-generation and cold checkpoint probes; registry links remain in the worker boundary.
