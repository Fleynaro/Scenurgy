# Geometry quality reviews

[Project](../../README.md) · [Device and geometry quality policy](../../asset-packs/AGENTS.md#10-device-budgets-and-geometry-quality)

The Models toolbar reports **LOD** (distance), **Geometry** (mesh budget), and
**Rendering quality** (material and shading) independently. A builder can keep
the same geometry for more than one setting. Fine measurements belong to a
specific fixed camera, material quality and configuration, not an entire pack.
The presence of an adjustable card does not imply richer detail in every
subassembly or at Far.

`node node_modules/vite-node/vite-node.mjs tools/gallery-geometry-audit.ts`
lists the installed adjustable and fixed cards by pack without building them.
Use it to find unreviewed candidates; it does not prove quality, runtime
behavior or speed. Review at the intended viewing distance. Work on visible
silhouettes and fitted components before raising tessellation across a whole
model.

## Native comparison sets

- [Household objects](indoor-props/README.md)
- [Motorcycle windshield and pressed trim](../../asset-packs/vehicles/motorcycles/README.md)
- [Y-wing instrument banks](../../asset-packs/star-wars/spacecraft/ships/y-wing/README.md) and [X-wing pilot station](../../asset-packs/star-wars/spacecraft/ships/x-wing/README.md)
