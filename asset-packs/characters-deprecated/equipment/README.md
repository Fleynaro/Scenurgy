# Character fitting bodies

Both actor cards opt in to [retained Outfit fitting](../../../apps/client/gallery/README.md#retained-outfit-body). Their neutral meshes and rig must stay immutable. A new body setting or LOD prepares a fresh target, even when the stable instance ID has not changed. The [transfer test](../../../tests/integration/assets/retained-wardrobe.test.ts) exercises real worker buffer ownership and includes a mixed-ancestry actor.

[Character pack](../README.md) · [Asset SDK](../../../packages/asset-sdk/README.md) · [Builder architecture](../../../docs/BUILDER_ARCHITECTURE_PLAN.md)

The [equipment entry point](index.ts) adapts both live figure builders to the public equipment contract. This is a worker-local fitting target, **not** another persisted provider edition, a rendered outfit or a World write. Existing character recipes keep their garment selectors, colors, clip palettes and pin hashes. The [human card](../gallery.ts) and [species card](../species/gallery.ts) load this adapter only through their optional equipment hook.

## Build and ownership

```ts
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";

const body = await buildEquipmentBody(
  "species",
  { lod: "mid", lynx: 0.6, tideborn: 0.4, armLength: 0.86, horns: 0.75 },
  "traveller-3",
);
```

1. Validate sparse or complete controls with the original human or species codec. Project the [baked garment controls](controls.ts) onto their neutral assignment, without editing the input. Removing a material batch after building an old suit would leave holes because baked garments **replace** skin. Hair, facial hair, markings and face paint remain. The UI should show a dressed composition rather than treating this fitting mesh as a complete outfit.
2. Ask the installed version 1.3 builder for exactly one representation (`near`, `mid` or `far`; default near), with the ordinary gallery lease and deterministic seed 1. The species assignment stays raw at that boundary; its phenotype is resolved separately for sockets, so the inherited scale never multiplies twice. The SDK validates the geometry against the prepared construction before exposing its hierarchy.
3. [Bind coverage](coverage.ts) from each emitted range through its checked part and parent chain. Skin materials often span several regions. The drawable batch name is not the owner, and a construction-only group has no triangles of its own. Fail on a missing rig, normals, weights, mandatory region or unknown surface root. Keep the original buffers, expression deltas, joints, clips and finishes; transfer ownership only when composition has finished.
4. [Measure the admission target](target.ts) from index windows in this representation. The actor key defaults to the neutral appearance hash in standalone previews; pass an application-owned ID to distinguish identical actors. Resolved body channels are normalized, stature is in metres and appendage clearance encloses the farthest corner of its indexed bounds about its own attachment root. This is a conservative **bind-pose** measurement, not a physics collider or proof of dynamic cloth clearance.

## Coordinate and coverage contract

Right-handed metres, +X anatomical left, +Y up and +Z forward. Every joint exposes a same-name anchor and socket. Additional head-bound anchors are `leftEye`, `rightEye` on the corneal chart, `leftEar`, `rightEar` at the ear roots, and `nose` at the nasal tip. Poses are absolute in the asset frame. Rebuild for changed anatomy, never reuse a different actor's bone indices.

Regions partition actual visible owners: `head` includes the face, eyes, mouth and cosmetics; `ears`, `hair`, `beard`, `crown` (cranial and facial appendages), `neck`, `chest`, `abdomen`, `pelvis`, `dorsalFin`, `tail`, and each side's `UpperArm`, `Forearm`, `Hand`, `Thigh`, `Shin` and `Foot`, e.g. `rightHand`. Digits and claws belong to their hand or foot. Omitted surfaces do not appear in the partition. Slot IDs come from the SDK's canonical catalog; `body:tail` requires a real tail. Sockets are stable across levels; optional surface IDs and tight bounds can change with tessellation.

Coverage metadata is proportional to parts, ranges and joints. Measuring indexed regions visits the selected index stream once, plus one scan of appendage windows. Slices alias the validated streams; the adapter does not build a near mesh for a far request. Base triangle and byte budgets remain those of the [human](../human/README.md) and [species](../species/README.md) builders. A composed wardrobe has additional cost. No mobile performance or animated cloth-intersection guarantee follows from these checks.

## Reproduce

From the repository root, run `npx vitest run tests/unit/character-equipment-body.test.ts --maxWorkers=1 --minWorkers=1`. The [body suite](../../../tests/unit/character-equipment-body.test.ts) checks an outfitted human against its neutral counterpart, a fully articulated hybrid at three detail levels, corneal sockets against real pupil vertices, disjoint range ownership, malformed dormant controls and retained pins. For the original standalone visual baselines and their limits, see [human and hybrid comparisons](../README.md#visual-review). These baselines are not outfit rendering evidence.

## Basic items, separate from the body

[Wearable discovery](../wearables.ts) registers two [independent stretch-knit underlayers](underlayers/README.md) and a [tailored headwear provider](headwear/README.md). The character cards offer both underlayers as visible editable defaults for a new outfit. They are not injected into the neutral body, and the two builders have no dependency on another pack’s clothing. The ordinary standalone suit, gloves, trousers, footwear and other baked selections retain their existing seam and material rules. They are not silently translated into independent items.

The [shared textile controls](textile.ts) use packed sRGB8 dyes and normalized surface responses. The [composition tests](../../../tests/unit/character-equipment-headwear.test.ts) verify real geometry, coverage, a historical hat comparison and three levels through the SDK and runtime. These are worker tests, not renderer or mobile performance evidence.
