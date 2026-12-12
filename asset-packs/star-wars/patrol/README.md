# Polar patrol

[Setting pack](../README.md) · [Editor presets](../wearables.ts) · [Builder controls](builder.ts) · [Integration checks](../../../tests/integration/assets/equipment-packs.test.ts)

The cuirass exposes its indexed volumes on the chest region to independent directional mounts. This includes rib bands and the actual raised back or fin fairing, not merely the nominal thickness of the lining. Surface scuffs are optical only. [Clearance tests](../../../tests/integration/assets/equipment-clearance.test.ts) measure the resulting load separation at each LOD.

Choose **Polar patrol • segmented armor** for the complete original procedural costume. Its nine pieces are separate providers: undersuit, helmet, cuirass, pauldrons, gauntlets, greaves, gloves, belt and boots. **Patrol • flight deck** keeps the suit, gloves, belt and boots. No source model, weapon mechanics or character implementation is required.

The body supplies bind-space landmarks and skinned surfaces in metres (+X anatomical left, +Y up, +Z forward). [Cross sections](sections.ts) measure the torso at successive heights. [Shells](shells.ts) wraps the resulting profile in a segmented plate silhouette, allowing space for a dorsal fin and measuring the crown before enclosing the head. [Limbs](limbs.ts) follows joint pairs, leaving dark flexible gaps at articulated joints. [Finishes](finish.ts) separates the coating, trim and other materials. Changing pouch count or scratches changes the corresponding geometry, not the underlying body.

The helmet reserves the eyewear slot. For a mixed species try `saurian: 0.35, lynx: 0.30, reef: 0.35`: inspect the tall rear fairing and free tail. A pure drake's broad crown does not fit the closed helmet; use the open outfit instead of hiding the appendage. Fitting and rigid attachment are not a simulation of moving plates.

Near, mid and far sample fewer profile segments and omit small details while retaining separate screen, dome and carapace ranges. Five fixed views of the assembled human measured 29,648 / 16,436 / 5,688 triangles including the body. The mixed species measured 40,456 / 20,680 / 7,140. These are bind-pose samples, not mobile budgets. Check geometry, layer conflicts and item ownership with `npx vitest run tests/integration/assets/equipment-packs.test.ts` from the repository root. True optical visibility, arbitrary animated poses and physical collision remain outside these tests.
