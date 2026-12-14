# Human builder (characters 1.0.0 archive)

[Characters](../README.md) · [Body and garments](body/README.md) · [Head and hair](head/README.md) · [SDK](../../../packages/asset-sdk/README.md)
This directory preserves the original procedural equations and domains from commit `69198d4` for [pinned worker replay](../worker-assets.ts). Only an exact 1.0.0 catalog can open this [link](index.ts). The [current implementation](../human/README.md) may change anatomy and defaults independently. Reuse the unchanged stream writer and guard its output with the frozen manifest and geometry digests in the [registry test](../../../tests/integration/assets/human.test.ts). Run `npm exec vitest run tests/integration/assets/human.test.ts` before changing shared dependencies. This archive has no separate gallery or new authoring surface.

The [parameter decoder](parameters.ts) admits a sparse set of appearance controls. The exported `fields` and `defaults` are the complete schema, shared by direct callers and the model library. The [body controls](body/parameters.ts) and [head controls](head/parameters.ts) specify stable option IDs, group names and display ranges.

Stature is 1.45–2.10 m from ground to crown. Head height ranges from 12.3 to 14.5 percent of stature. The `femininity` blend changes adult morphology. All shape factors are independent continuous values from zero to one, with a 0.01 editor step. The body can carry substantial muscle and fat together. Pigmentation, clothing, hair and eyes use packed sRGB integers from 0 through 16777215. The builder never guesses a style or skin colour from a body shape. Choosing `none` in all three garment slots requests a smooth mannequin with no genital geometry.

The local frame uses metres, Y up, Z forward, positive X on the figure's left. Parameters describe a neutral bind pose. Facial coefficients and pose controls belong to a specific live instance, so changing an expression never changes a recipe hash. The fixed morphology is independent of the seed.

## Local geometry

The [mesh writer](../human/mesh.ts) declares a semantic tree and a parent-first bind skeleton in metres. Hierarchy-only groups have no triangles. Each physical part registers a draw function, a palette role and the last visible level. Materialization executes only the requested level and emits one hardware draw per occupied finish. Adjacent surfaces retain separate stable index intervals. Shared anatomical joins can reuse a vertex with identical weights. Poles omit collapsed triangles. Thin sharp folds use isolated facet normals where a smoothed normal would face inward.

Normals are accumulated from right-handed triangle area vectors after Float32 quantization. Sparse offsets travel with a vertex when a hard crease splits it. Every vertex carries four normalized influence lanes and may carry an RGB tint in linear space. Mesh data belongs to a single build. Cancellation is checked between components. The SDK checks the final ranges, orientation, bounds, rig indices and resource use.

## Motion after construction

[Motion authoring](motion.ts) derives a shared 51-joint hierarchy from anatomical rest centres. It includes the pelvis, spine, chest, neck and head, two shoulder girdles, upper arms, forearms, hands, 30 finger joints, thighs, shins, ankles and toe pivots. Each draw uses that same palette. The [Babylon adapter](../../../apps/client/gallery/rendering/rig.ts) maps it to a native skeleton and creates an animation group for the active clip. The authoring samples are identical at all LODs.

Idle, walk, run, wave, squat, nod, clench hands and T-pose are in-place cycles or held poses. The sagittal two-link solver uses each leg's actual projected lengths and bind angles. A sole counter-rotation cancels the hip and knee pitch. This is flat-floor preview motion with no terrain queries or authoritative root displacement. T-pose rotates the arm segments from the low A-pose used during construction.

The rig exposes the 52 [ARFaceAnchor coefficients](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation) in anatomical left/right convention and eight named editable mixes. They are sparse additive shape displacements, including a product correction for jaw opening with lip closure. This interface consumes coefficients. It does not capture a camera feed or require Apple hardware. A smile and walk can be applied together to one instance through the returned player:

```ts
const player = viewer.setModel(model, true);
player?.set({
  clip: "walk",
  playing: true,
  weights: { mouthSmileLeft: 0.8, mouthSmileRight: 0.8, cheekSquintLeft: 0.35 },
});
```

Supply the complete desired weight map on each update. An empty map returns the face to neutral. Pass `clip: null` to return the body to bind pose. Use `player.pose` to read current time, speed and weights. Disposing the viewer releases native resources.

## Worker contract

The [HumanBuilder](builder.ts) accepts a verified manifest digest. Preparation generates deferred components and seals the complete appearance, inventory, physical interfaces and three detail declarations. Build rechecks the pin, recipe digest and rederived construction, samples only the requested level, and returns the active rig with the geometry. Missing assets, unknown controls and corrupted recipes fail explicitly. Cancellation stops between components. Insufficient host work or representation budgets return a bounded unknown result. Each call owns its buffers. The shared worker registry supplies operation and validation telemetry.

[Construction](construction.ts) uses a kinematic standing capsule, two floor interfaces and two wrist attachment points. The capsule is a locomotion proxy. It does not describe the individual visible surfaces, animate extremity contacts or support ragdoll physics. The nominal floor allowance is 600 N per port. Fracture is explicitly disabled. [Materials](materials.ts) separate semantic stock, PBR finish, dye and local linear tint. Hair, skin and garments are opaque. The torso, ears, eyes, nose, teeth, lips, individual digits, seams and other components remain addressable through their index ranges. Studio mesh isolation operates on batched draws.

The three levels reserve up to 50,000 / 24,000 / 10,500 triangles and 8 / 4 / 2 MiB of transferable streams respectively. Detail loss includes reduced section counts, fewer hair strands and removal of small features. These are engineering caps and authored error allowances for the bind shape. They are not measured peak heap usage or guarantees for arbitrary joint rotations. CPU work scales with sampled vertices, affected morph entries, triangle count and the bounded clip library.
