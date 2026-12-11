# Local terrain for model previews

[Nature pack](../README.md) · [Gallery entry](../gallery.ts) · [Model library](../../../apps/client/gallery/README.md)

[Ground helpers](ground.ts) give the [terrain](../terrain/gallery.ts), [water](../hydrology/gallery-lake.ts) and [vegetation](../vegetation/gallery.ts) previews one local frame and cell. Each builder owns the examples and the height recipe. The recipe digest and height evaluator feed the [terrain tile builder](../builders/tile.ts), including its normal sampling halo. Water clipping uses that tile's actual bank buffers. Unsupported subdivisions and incompatible bank index formats fail before display.

The gallery worker owns each survey. There is no connection to a resident World tile or streaming schedule. Run `npx vitest run tests/unit/pack-gallery.test.ts` to [rebuild and compare the examples](../../../tests/unit/pack-gallery.test.ts).
