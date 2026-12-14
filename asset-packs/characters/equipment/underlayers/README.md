# Stretch-knit vest and shorts

[Character equipment](../README.md) · [Wearable registration](../../wearables.ts) · [SDK](../../../../packages/asset-sdk/README.md)

[Underlayer](builder.ts) supplies two independently selectable garments. The vest (`characters/base-top`) occupies `body:torso` and covers chest and abdomen. The shorts (`characters/base-bottom`) occupy `body:legs` and cover the pelvis and both thighs. The controls are independent per piece: fabric dye and waist-panel dye (packed sRGB8), roughness, near weave and fading (0–1). Navy is the starting palette; plum and clay are editable examples. Neither piece decides which other items a body must wear.

The fit uses the SDK's indexed region cuts and four-way skin in right-handed asset metres. Extrude along unit normals through 0.5 mm of ease and 1.5 mm of cloth, then pin free boundary vertices to the original anatomical seams. Count undirected edge incidence modulo two in each manifold cut. Shared internal edges cancel; the remaining endpoints follow the original collar, armholes, waist and cuffs during playback. The original normal field is retained for smooth shading. No body tint, original vertex pigment or editor-specific mannequin becomes part of the garment.

Each region retains its own `knit.<owner>` pick identity and an independently maskable fitted-shell tag. The runtime can suppress just the portions behind a more external opaque garment. Work and temporary edge sets are bounded by the selected triangle count; LOD0/1/2 reuse the actual body tessellation and weights without building a different level. No simulation, extra World collider or new locomotion support is introduced. The offset is nominal, not a guarantee against intersections in extreme animated poses.

Run `npx vitest run tests/unit/character-equipment-headwear.test.ts --maxWorkers=1 --minWorkers=1` at repository root. The [test](../../../../tests/unit/character-equipment-headwear.test.ts) checks each piece separately, the real displacement relative to the measured skin, dye editing and combined rendering inputs. Inspect front and side seams on the seated and standing figure in the gallery before visual acceptance.

## Native Models review

![Stretch vest · Default · native Babylon HD](context-base-top.jpg)

**Stretch vest · Default** · 37,020 triangles.

![Stretch shorts · Default · native Babylon HD](context-base-bottom.jpg)

**Stretch shorts · Default** · 37,020 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
