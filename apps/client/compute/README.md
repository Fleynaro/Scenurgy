# Browser compute transport

[Parent overview](../README.md)

Owns the persistent worker realm, admitted job queue, transfer limits, cancel/timeout behavior and the versioned command envelope. Jobs do not write World state or own Babylon resources.

**Entry point:** [compute-browser.ts](compute-browser.ts). The worker entry retains the normal Vite module-worker URL. Run the foundation browser worker probe or unit compute-pool tests.

Submodules: [logic](logic/README.md).

[Static optical snapshots](../perception/README.md#shared-worker-execution) use one bounded realm-local index. Installing, casting and releasing are ordinary read-only compute jobs with explicit trace context.
