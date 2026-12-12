# City clothing

[Wardrobe](../README.md) · [Builders and controls](builder.ts) · [Surface queries](../notions.ts)

Apply **City commuter** and remove the backpack to inspect the jacket from behind. Tee, jacket and trousers follow the caller's triangulated body regions. The SDK expands them along the skin, using the accumulated layer depth in metres. At sharp concavities local compression is allowed to preserve triangle orientation. Trim follows the front cross-section rather than a fixed depth, so a change in girth does not leave the entire fastening floating.

Trainers follow the foot joint and measured foot envelope. Fabric, fastening, upper and sole retain separate PBR finishes. The selected skin detail determines cloth tessellation; footwear and trim reduce geometric detail independently. Compare all three LOD using the [pack checks](../../../tests/integration/assets/equipment-packs.test.ts).
