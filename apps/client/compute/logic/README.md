# Logical compute jobs

[Parent overview](../README.md)

Encodes trusted admission and role-snapshot inputs, invokes the logical solver inside the worker, and validates the result envelope before publication elsewhere. The worker proposes; the client still verifies and owns World writes.

**Entry point:** [logical-client.ts](logical-client.ts). See the foundation logical probe and the role/solver tests. This folder does not implement the portable solver itself.
