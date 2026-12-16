# Human builder

[Characters](../README.md) · [Body and garments](body/README.md) · [Head and hair](head/README.md) · [SDK](../../../packages/asset-sdk/README.md)

## Default Human

Select **Models → Characters → Human** (`characters/human`). The
[Studio mesh builder](native/README.md) uses the actual paired vertex
positions and triangle indices. Select **Studio · male** or **Studio · female**
to compare the reference shapes, then adjust proportions or mix profiles.
**Regenerate** builds the edited mesh. **Animate** plays the same rig and
facial controls without rebuilding it.

| Pearl grey · buttons and collar | Frostline · beard and jaw |
| --- | --- |
| ![Fitted dress shirt](native/pearl-grey.jpg) | ![Pointed beard](native/frostline.jpg) |
| **Rider · zipper and pockets** | **Street runner · glove detail** |
| ![Jacket and jeans](native/rider.jpg) | ![Articulated fingers](native/fingerless.jpg) |

The card has 53 presets and 143 fields, including 30 mixable profiles,
28 trait controls and the geometry selector. The native body uses 61
joints, plus four when a tail is present, and 52 facial channels. The
clothes fit this mesh. The suit coat, zip jacket and bomber have independently shaped outer panels. No loose cloth simulation or third-party
equipment adapter is implied. Hair, eye whites and some garment edges
remain stylized, especially in close-up or on extreme blends.

## Image index

The 59 Babylon captures below include original 720 × 405 studies and refreshed 1280 × 720 outerwear frames.
These are images, not 59 different presets. They include detail views,
different LODs and earlier review passes. In particular, the base and
portrait studies predate the eye refinements. See the
[annotated gallery](native/README.md) for the stages and measurements.

**Base meshes and a walk pose**

[Studio male · Near](native/male.jpg) · [Studio female · Near](native/female.jpg) · [Male face](native/male-face.jpg) · [Female face](native/female-face.jpg) · [Runner walking](native/runner-walk.jpg)

**Portraits**

[Mira](native/mira.jpg) · [Leon](native/leon.jpg) · [Iris](native/iris.jpg) · [Pavel](native/pavel.jpg) · [Asha](native/asha.jpg) · [Emil](native/emil.jpg)

**Tailoring, footwear and gloves**

[Slate](native/slate.jpg) · [Tie and lapels](native/lapels.jpg) · [Pearl grey](native/pearl-grey.jpg) · [Rider](native/rider.jpg) · [Transit](native/transit.jpg) · [High tops](native/high-tops.jpg) · [Field kit](native/field-kit.jpg) · [Boots](native/boots.jpg) · [Gloves](native/gloves.jpg) · [Street runner](native/street-runner.jpg) · [Trainers](native/trainers.jpg) · [Fingerless gloves](native/fingerless.jpg)

**Grooming and paint**

[Walnut](native/walnut.jpg) · [Frostline](native/frostline.jpg) · [Procession](native/procession.jpg) · [Marsh courier](native/courier.jpg)

**Profiles and blends**

[High elf](native/high-elf.jpg) · [Ash elf](native/ash-elf.jpg) · [Wood elf](native/wood-elf.jpg) · [Orc](native/orc.jpg) · [Stonekin](native/stonekin.jpg) · [Glass grey](native/grey.jpg) · [Ash × orc](native/ash-orc.jpg) · [Half-elf](native/half-elf.jpg) · [Ash × orc walking](native/hybrid-walk.jpg)

**Crowns and ears**

[Tideborn](native/tideborn.jpg) · [Nightborne](native/nightborne.jpg) · [Orchid](native/orchid.jpg) · [Pearl seer](native/pearl.jpg) · [Suncrest · Near](native/suncrest.jpg) · [Suncrest · Mid](native/suncrest-mid.jpg) · [Suncrest · Far](native/suncrest-far.jpg)

**Tails, fins and growths**

[Reef walker](native/reef.jpg) · [Back and tail root](native/reef-sail.jpg) · [Abyssal](native/abyssal.jpg) · [Kelp glider](native/kelp.jpg) · [Frost giant](native/frost.jpg) · [Mantid](native/mantid.jpg)

**Humanoid head variants**

[Saurian](native/saurian.jpg) · [Basalt drake](native/drake.jpg) · [Viper](native/viper.jpg) · [Copperfin](native/copperfin.jpg) · [Lynxkin](native/lynx.jpg) · [Tundra pelt](native/tundra.jpg) · [Dune hound](native/hound.jpg) · [Snowcat](native/snowcat.jpg)

**Additional geometry levels**

[Studio male · Mid](native/mid.jpg) · [Studio male · Far](native/far.jpg)

## Human · Procedural

Select **Human · Procedural** (`characters/human-procedural`) for the
previous fitted builder. The sections below describe that implementation
and the installed worker, not a change to World recipes.

The [parameter decoder](parameters.ts) admits a sparse set of appearance controls. The exported `fields` and `defaults` are the complete schema, shared by direct callers and the model library. The [body controls](body/parameters.ts) and [head controls](head/parameters.ts) specify stable option IDs, group names and display ranges.

Stature is 1.45–2.10 m from ground to crown. Head height ranges from 12.3 to 14.5 percent of stature. The `femininity` blend changes adult morphology. All shape factors are independent continuous values from zero to one, with a 0.01 editor step. The body can carry substantial muscle and fat together. Pigmentation, clothing, hair and eyes use packed sRGB integers from 0 through 16777215. The builder never guesses a style or skin colour from a body shape. Each garment, glove and head covering has an independent omission choice. The [cosmetic controls](head/paint-options.ts) select placement, height, size and two packed pigments.

The neutral example separates `armSize` from `muscle` and `fat`. The arm samples the actual waist, hem and hip widths before placing the elbow and wrist. This keeps the resting hand near the leg on slim builds and allows a loose sleeve on a broader torso. The near shader uses asset-space millimetres for cloth and skin and a two-coordinate guide for combed hair. Mid and far omit these shader details and the guide buffer. The [gallery measurements](../README.md#visual-review) include these buffers where present.

The local frame uses metres, Y up, Z forward, positive X on the figure's left. Parameters describe a neutral bind pose. Facial coefficients and pose controls belong to a specific live instance, so changing an expression never changes a recipe hash. The fixed morphology is independent of the seed.

## Local geometry

The procedural edition uses the [Blender Studio body and face fitting pipeline](base/README.md).
Two independent source forms anchor the ends of the original morphology blend.
See the [15 procedural full-body presets](../figures.jpg) and [their HD portraits](../portraits.jpg).
The same semantic charts, motion fields and clothing controls remain editable.

The [mesh writer](mesh.ts) declares a semantic tree and a parent-first bind skeleton in metres. Hierarchy-only groups have no triangles. Each physical part registers a draw function, a palette role and the last visible level. Materialization executes only the requested level and emits one hardware draw per occupied finish. Adjacent surfaces retain separate stable index intervals. Shared anatomical joins can reuse a vertex with identical weights. Poles omit collapsed triangles. Thin sharp folds use isolated facet normals where a smoothed normal would face inward.

Normals are accumulated from right-handed triangle area vectors after Float32 quantization. Sparse offsets travel with a vertex when a hard crease splits it. Every vertex carries four normalized influence lanes and may carry an RGB tint in linear space. Mesh data belongs to a single build. Cancellation is checked between components. The SDK checks the final ranges, orientation, bounds, rig indices and resource use.

## Motion after construction

[Rig assembly](motion.ts) with [in-place clips](../../animations/clips.ts) derives a shared 61-joint hierarchy from anatomical rest centres. It includes the pelvis, spine, chest, neck and head, two shoulder girdles, upper arms, forearms, hands, 30 finger joints, thighs, shins, ankles and toe pivots. Each draw uses that same palette. The [Babylon adapter](../../../apps/client/gallery/rendering/rig.ts) maps it to a native skeleton and creates an animation group for the active clip. The authoring samples are identical at all LODs.

Idle, walk, run, wave, squat, nod, clench hands and T-pose are in-place cycles or held poses. The current walk and run previews use the [shared calibrated gait](../../animations/kinematics/README.md#calibrating-level-walking-and-running), solving on this rig's measured links with a stationary ankle during flat support and heel/toe roll in recovery. Retained pre-Studio editions keep their original planar recipe. This is flat-floor preview motion with no terrain queries or authoritative root displacement. T-pose rotates the arm segments from the relaxed stance used during construction.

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

### Rig revision 1.2

The rig has 61 deforming joints. The lumbar and cervical pivots split long trunk and neck arcs. Eight leaf helpers on upper arms, forearms, thighs and shins sit halfway between adjacent landmarks. Local twist about this line affects the [skin weights](body/frame.ts) without feeding back into a solved limb. The existing 30 phalanges and 52 facial channels keep their identity. The renderer still uses four weight lanes per vertex. This revision changes the current manifest pin and palette order. Rebuild 1.1 previews and re-author numerical indexes from joint IDs. No 1.1 recipe migration is provided. The isolated 1.0 reader stays intact.

[Inspect the revised rig](../rig-1.2.jpg) at the middle of the embedded wave, front, right, back, left and perspective for near, mid and far detail. The three rows show the default clothed figure in the Asset Browser at 37,708, 17,731 and 6,900 triangles. The [geometry test](../../../tests/integration/assets/human.test.ts) checks that all ten new joints influence indexed vertices even at the coarsest level.

## Procedural Models review

[Rowan · original procedural capture](context.jpg)

**Human · Procedural · Rowan** · 37,692 triangles.

[HD settings and reproduction](../README.md#historical-native-models-review)

## Ara source preparation

[Pinned Ara source geometry](generated/provenance.json) is staged separately
from a Models or gameplay migration. See the [offline converter](../../../tools/ara-geometry/README.md)
for reproduction and [source licence](generated/LICENSE.txt) for credits.
