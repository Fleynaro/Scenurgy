# Joinery preview controls

[Interior pack](../README.md) · [Gallery entry](../gallery.ts) · [Asset SDK](../../../packages/asset-sdk/gallery.ts)

[Fields](fields.ts) derives metre and angle inputs from each builder's construction limits. The caller supplies the construction families. Wood, variation seed and geometry level use a shared set of controls. [Finishes](finishes.ts) maps the prepared material identifiers to inspection colours and roughness. These helpers supply only the preview worker.

The [chair](../builders/chair/gallery.ts) and [table](../builders/table/gallery.ts) own their complete example values and call the [provider adapter](../../../packages/asset-sdk/gallery-provider.ts) for geometry. Unsupported combinations can still fail construction after individual controls pass their range checks. The viewer reports the failure. Run `npx vitest run tests/unit/pack-gallery.test.ts` for the [example and geometry checks](../../../tests/unit/pack-gallery.test.ts).
