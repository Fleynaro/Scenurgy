# Browser compute transport

[Parent overview](../README.md)

Owns the persistent worker realm, admitted job queue, transfer limits, cancel/timeout behavior and the versioned command envelope. Jobs do not write World state or own Babylon resources.

**Entry point:** [compute-browser.ts](compute-browser.ts). The worker entry retains the normal Vite module-worker URL. Run the foundation browser worker probe or unit compute-pool tests.

Streamed elevation and furnishing borrow submit-only ports from `acquireBrowserCompute`
in the same page realm. Overlapping lifetimes share the existing queue, reservations
and watchdog, not a second scheduler. Releasing one port cancels its jobs without
closing another port. Running bytes stay charged until the worker replies or is lost;
the last release closes it immediately. No worker starts just to hold a port.
This is not cross-tab sharing. Resident optical state and other dedicated owners
still use their own lifetimes.

Submodules: [logic](logic/README.md).

[Static optical snapshots](../perception/README.md#shared-worker-execution) use one bounded realm-local index. Installing, casting and releasing are ordinary read-only compute jobs with explicit trace context.
