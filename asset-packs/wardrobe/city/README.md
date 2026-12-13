# City clothing

[Wardrobe](../README.md) · [Builders and controls](builder.ts) · [Surface queries](../notions.ts)

Apply **City commuter** and remove the backpack to inspect the jacket from behind. Tee, jacket and trousers follow the caller's triangulated body regions. The SDK expands them along the skin, using the accumulated layer depth in metres. At sharp concavities local compression is allowed to preserve triangle orientation. Trim follows the front cross-section rather than a fixed depth, so a change in girth does not leave the entire fastening floating.

Trainers follow the foot joint and measured foot envelope. Fabric, fastening, upper and sole retain separate PBR finishes. The selected skin detail determines cloth tessellation; footwear and trim reduce geometric detail independently. Compare all three LOD using the [pack checks](../../../tests/integration/assets/equipment-packs.test.ts).

## Native Models review

![Union • tee · Union · native Babylon HD](context-tee.jpg)

**Union • tee · Union** · 39,516 triangles.

![Union • zip jacket · Union · native Babylon HD](context-jacket.jpg)

**Union • zip jacket · Union** · 41,052 triangles.

![Union • cargo trousers · Union · native Babylon HD](context-trousers.jpg)

**Union • cargo trousers · Union** · 37,980 triangles.

![Union • trainers · Default · native Babylon HD](context-runners.jpg)

**Union • trainers · Default** · 37,092 triangles.

[HD settings and reproduction](../README.md#native-models-review)
