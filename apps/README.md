# Applications

[Root](../README.md) · [Architecture](../docs/IMPLEMENTATION_PLAN.md)

Applications compose engine packages at runtime:

- [Browser client](client/README.md): player, worker/renderer lifecycle and diagnostics.
- [World host](world-host/README.md): headless authoring, preset exchange and reviewed Director translation.
- [Studio](studio/README.md): a separate entry and isolated reference previews.

The authoritative journal is the engine's [World package](../packages/world/README.md); applications
must use its checked command path instead of writing state from rendering or specialist code.
