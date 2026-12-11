# Browser World persistence and views

[Parent overview](../README.md)

Persists an approved small World checkpoint in browser storage and reads committed asset metadata. Does not own the event reducer, platform-independent journal, or provider mesh generation.

**Entry point:** [root-checkpoint-store.ts](root-checkpoint-store.ts). The checkpoint probe exercises exact catalog pin, replay and restoration boundaries.
