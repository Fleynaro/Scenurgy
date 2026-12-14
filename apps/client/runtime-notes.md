# Browser client runtime notes

[Client map](README.md) · [World generation architecture](../../docs/VECTOR_WORLD_GENERATION_PLAN.md)

The menu, map editor, asset browser, diagnostic probe and Studio have
separate document URLs. **New world** always opens
[the map editor](generation/README.md). The editor validates versioned
requirements before creating a worker. Geometry construction happens
under a bounded pool. Mesh transfer, GPU ownership and the moving window
are independent of the editable map. Cancellation or a newer revision
revokes stale results rather than installing partial geometry. Device
preferences affect presentation and never the generated document.

The [reference probe](diagnostics/README.md) confirms a real compute worker,
GPU material program and Havok scene before displaying readiness. It is a
diagnostic reference, not a second world generator. The
[Asset Browser](gallery/README.md) owns separate model selections, native
asset workers and the optional model prompt, which only edits the
current builder's validated controls.

[Browser World persistence](world/README.md) is an independent read/write
API for a host-authorized runtime journal. The map editor does not open
that database. Export a map before closing the tab. Import resumes the
map, not simulation, the observer pose or a stored runtime checkpoint.

Use targeted [editor browser tests](../../tests/browser/vector-editor.spec.ts)
for Home-to-generation flow, native rendering, cancellation and a signed
flight seam. Record geometry tier, rendered surface quality, software or
hardware renderer and actual measured boundaries before comparing
performance. A software desktop run is not mobile acceptance.
