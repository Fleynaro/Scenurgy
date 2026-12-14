# Applications

[Root](../README.md) · [Generation architecture](../docs/VECTOR_WORLD_GENERATION_PLAN.md)

- [Browser client](client/README.md): Home, the vector world editor, Asset
  Browser, worker/renderer lifecycle and diagnostics.
- [Local prompt host](world-host/README.md): optional server-side relay for
  Asset Browser parameters and VectorMap drafts. The generator remains local.
- [Studio](studio/README.md): independent engine and asset previews.

Vector generation runs offline in the browser. Rendering does not own the
logical entity journal or turn a preview into a saved simulation.
