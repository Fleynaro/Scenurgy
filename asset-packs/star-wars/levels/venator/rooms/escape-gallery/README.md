# Venator · Escape Pod Gallery

## HD inspection

![Circular rescue hatches and raised side platforms beneath overhead arches](../../hd/venator-escape-gallery.jpg)

**Venator · Escape Pod Gallery** · LOD 0 · 9,192 triangles · 15 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Compartments and measured costs](../README.md) · [Builder](index.ts) · [Inputs](../../passages/controls.ts)

![Sealed evacuation hatches under a returning rib system](preview.jpg)

`buildVenatorEscapeGallery(lod, edits)` interprets the supplied escape-pod-room studies. `berths` (1–4 pairs, default 3) divides the length into transverse stations; each side gets a collar, hatch, fenders and an aisle marker. `collar` (0.8–1.35 m reference radius, 1.08 default) scales concentric plates; `fasteners` (4–12, default 8) places separate radial locks. **Long evacuation deck** spreads four pairs through a 25 m bay. The hatches are sealed architecture: no spawned craft, moving hatches or spurious walk routes.

Native camera: `venator-escape-gallery 0 .82 1.7 -9.6 0 2.1 2.4 1.19`.
