# Bridges and flyovers

[Routes](../README.md) · [Structure and parameter domains](index.ts) · [Editable designs](gallery.ts) · [Tests](../../../tests/unit/routes/bridges.test.ts)

![Captured Models renders: a stayed span, a curving ramp, a truss, a footbridge, glowing rails and an open transfer deck](examples.jpg)

Open **Models → Routes → Bridges & flyovers** (`/models.html?model=routes%2Fbridges`). Select a preset and press **Regenerate** after editing. These captures are the Gallery worker's actual geometry in local Chromium/SwiftShader, **Day**, grid off, default perspective, **Save PNG**. Rows: Harbour stays and Hillside slip road; Riveted crossing and Stone footway; Lightline and Bare heavy transfer. The studio ground plane is not a placement or terrain solver.

## Contract

`buildBridge(path, width, overrides?, lod?, signal?)` returns checked SDK construction, indexed appearance batches, static triangle contacts with their own SHA-256, two deck sockets and pier witnesses. `bridgeDeckPorts` describes the same boundaries before building. The clear span runs between x = ±width/2 in each [route frame](../core/index.ts); the handrails sit outside it. The two outward `deck` ports are the top of the slab, **not** the top of an optional road surface, railhead or sleeper. A separate course must account for its own construction thickness. Wiring can use `addBridge` with that inset to omit the hidden top surface and internal caps. These are section geometry and attachment witnesses, not certified hydraulic, geotechnical, structural-load or traffic claims.

- Workshop path controls in [shape](gallery.ts) give min, max, step, default and units. The origin is (0, elevation, 0) metres in the model, heading +Z. Length is horizontal arc length. Positive turn bends toward +X; positive bank raises the right side. Rise and easing set vertical displacement and endpoint grade, independently. LOD 0, 1 and 2 are close, intermediate and distant views.
- Each row of [bridgeFields](index.ts) is minimum, maximum, suggested editor step, default and label. Width is the clear width in metres. Slab depth, stringer count and depth are separate. Piers are equally spaced **intermediate** stations snapped to actual deck samples. Shaft spread zero uses a central column, otherwise two columns; the value is the separation divided by deck width. The Y footing datum is independent of elevation.
- Rail height and rows control the side fence; zero height removes it. Panel length is an upper bound on side bay length; bends receive extra stations. Truss height zero removes the diagonal web. Member sets the width of the side bars. A positive tower height puts masts at supported piers. Stays extend in two directions per mast; no mast or no pier rejects nonzero stays. Deck, frame, pier and trim are independent sRGB swatches; frame metalness, weathering and edge emission are scalar parameters. No look switches the algorithm.
- A folded inside radius, out-of-range values, insufficient shaft spacing or buried bearing is refused. A shaft witness includes a conservative footing radius and the crosshead line. The composer must separately check surrounding geometry and end supports. The bare deck alone is not a complete road and applications must not infer that every possible span can bear a load. The collision proxy uses a continuous rail curtain where rail rows exist; it is not an optical mesh. Slotted opaque hardware, cables and members retain their individual pick identities.

![Harbour stays at close, medium and far detail](detail.jpg)

The Harbour example measured **5,656 / 2,920 / 2,320** triangles in Models. LOD1 removes stringer flanges, fine balusters and some stays; LOD2 removes collars, intermediate rails and more stays. Bare structures without ornamental layers can retain the same core cost. The deck, bearing, actual fixed contact faces, port basis and surviving addresses are not decimated away. [RouteSkin](../core/skin.ts) enforces explicit range, triangle, byte and contact limits and calls the SDK verifier. The [common sweep](../core/sweep.ts) uses a fixed chord resolution for actual structural seams. No mobile or physical load measurement is implied.

Run `npm exec vitest run tests/unit/routes/bridges.test.ts`. Cases include all presets at three LODs, measured contact vertices on a held-out sloping curve, invariant digest, profile mismatch, invalid footings and missing pier support. Browser evidence also includes inspection from the front, back, left and right.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Bridges & flyovers · Harbour stays**

![Bridges & flyovers, Harbour stays, rendered in the asset inspector](../previews/hd/bridges.jpg)
