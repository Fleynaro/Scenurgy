# Local terrain for model previews

[Nature pack](../README.md) · [Gallery entry](../gallery.ts) · [Model library](../../../apps/client/gallery/README.md)

[Ground helpers](ground.ts) give the [terrain](../terrain/gallery.ts), [water](../hydrology/gallery-lake.ts) and [vegetation](../vegetation/gallery.ts) previews one local frame and cell. Each builder owns the examples and the height recipe. The recipe digest and height evaluator feed the [terrain tile builder](../builders/tile.ts), including its normal sampling halo. Water clipping uses that tile's actual bank buffers. Unsupported subdivisions and incompatible bank index formats fail before display.

The gallery worker owns each survey. There is no connection to a resident World tile or streaming schedule. Run `npx vitest run tests/unit/pack-gallery.test.ts` to [rebuild and compare the examples](../../../tests/unit/pack-gallery.test.ts).

## Finite survey presentation

The terrain, water and distribution cards already include a bounded ground mesh. Their [shared survey stage](mineral.ts) uses the daylight light rig without the infinite shadow receiver or a second horizon. The separate rock volume faces its actual opening along positive Z. These choices do not affect the production generator or a saved region.

The worker supplies a 256 × 256 periodic soil or rock pigment and a 128 × 128 sediment pigment for water. World-space coordinates within this isolated sample, not vertex order, drive the UVs. Streaks follow the reach axis. The voxel chart uses the dominant face axis; normal direction affects UV choice only. The maps contain no scene light, reflection, cast shadow or ambient occlusion. They do not imply water transparency, fluid simulation or photorealism. Close detail is filtered by the HD viewer; simpler tiers retain the same survey.

The pixels require 262,144 B for land and 65,536 B for water before mip levels; add two float UV components per mapped vertex. No extra model triangles or draw calls are required. See the [recorded Gallery views](../previews/hd/README.md) and [transfer and geometry checks](../../../tests/integration/assets/gallery-surveys.test.ts).
