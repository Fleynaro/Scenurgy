# Open calf sleeves

[Wardrobe](../README.md) · [Builder](builder.ts) · [Section solver](sections.ts) · [Equipment contract](../../../packages/asset-sdk/equipment/README.md) · [Geometry probes](../../../tests/integration/assets/equipment-gaiters.test.ts)

Choose **Trail • alpine gaiters** for just the pair, or **Alpine trail** for a five-piece outfit. Try **Summit** (high, two amber bands) and **Moraine** (short, clay, no tape). On the human and mixed-species workbenches, switching bodies rebuilds the same item from the current knee/ankle sockets and shin triangles. Removing it changes neither trousers nor trainers. No body part is masked by the gaiters. The upper boot and rigid leg slots share the armor layer with this cut: combining it with another shaft or greaves is a conflict, not a rendering order.

## Controls and materials

- `lower` 20–42% (21) and `upper` 60–88% (84) locate the two openings along each ankle-to-knee height. The cuffs stay away from joint pivots. `ease` 0–8 mm (1) adds to the depth of any inner layer plus 2 mm air space and 1.5 mm nominal material.
- `border` 4–15% (8) of sleeve height per end, `roll` 0–3 mm (2) relief, `stripes` 0–3 (2), and `width` 2–6% (3) per stripe. Half-width canvas separates strips. Roll is a profile input before smoothing, omitted at far LOD.
- `canvas`, `binding`, `tape` are independent sRGB8 swatches (defaults #355d60, #192f3b, #ffb450). `roughness` 20–100% (71) and `wear` 0–100% (6) affect the canvas. The three opaque textile finishes use the pack's close-up weave. Tape has a smoother finish, not a retroreflective shader.
- Each side has its own `hem`, `shaft`, `cuff` and optional `flash.i` / `inset.i` hit ranges. Coincident boundary rows touch, not overlapping strips. With zero stripes the tape batch and its pick targets are absent.

## Fit and limits

The stateless builder runs inside the existing outfit materializer. The body provides right-handed metres (+Y up, +X wearer left, +Z forward). The indexed cuts and joint palette are borrowed only for this job. In order:

1. At each requested Float32 height intersect skin edges with the plane. Start with half the measured width. Normalize depth by a single aspect factor over the sleeve, so corresponding polygon sides on successive rows stay parallel.
2. Grow the section disk toward each escaping point by half its shortfall, shifting the centre equally. The old disk remains inside. For a protrusion between rows apply that same correction to both endpoints: linear centre/radius interpolation encloses the intermediate vertex. Distance minus radius is convex on a clipped triangle, so the cut endpoints and remaining original corners suffice.
3. Two axial passes open the sleeve over abrupt growth instead of cutting through it. Add the horizontal allowance, compensate the polygon apothem with `1/cos(π/sides)`, then restore the depth scale. Use [open lofts](../../../packages/asset-sdk/wearable-mesh.ts) with no disks across the limb. The two sleeves must occupy disjoint X intervals, with a 0.1 mm numerical margin. Missing, reversed, flat, unsupported or over-budget cuts refuse the request.
4. Bind each side to its own shin joint. These are one-sided open surfaces in the bind pose, not watertight solids, animated soft-body simulation or proof of arbitrary inter-item collision clearance. No separate rigid collider, fracture policy, World action, mobile timing or NPC visibility is implied.

Per leg the solver visits at most 32 sections × 48,000 indexed edges plus one corner pass per interval. No random seed, global cache, renderer or secondary worker is needed. The default pair uses 24 / 16 / 8 angular samples; 2,304 / 960 / 320 triangles; 97,152 / 45,184 / 17,152 bytes for positions, normals, indices and skin. Three colours use three draws and fourteen surface intervals across both legs. A third stripe raises the totals to 2,496 / 1,088 / 384 triangles and 109,056 / 53,120 / 21,120 bytes.

## What if?

The same [registered provider](../wearables.ts) works over bare shins and independent cargo trousers. A compatible new anatomy supplies the same channels and indexed measurements, not a name branch. No changes were made to historical outfits or to the default closed loft. Test through the actual composer:

```sh
npx vitest run tests/unit/wearable-fit.test.ts tests/integration/assets/equipment-gaiters.test.ts tests/integration/assets/equipment-packs.test.ts tests/unit/gallery-wardrobe.test.ts
```

The independent verifier clips original triangles to every emitted face's height interval and checks that face's signed plane. Across both legs on standard, lean, heavy and mixed bodies at three levels, the minimum measured horizontal gap was 4.55 mm to unmasked skin and 3.94 mm to the actual trousers (rounded down). A 25 mm panel translation fails that check. The tests also exercise lateral growth, missing anatomy, too much bulk, slot conflict and removed trim.

In a local gallery sweep, all 15 human and 36 species presets built the pair alone and with the starter layers at all three LODs (153 each). The five-piece outfit first built 152/153: Stonekin at mid rejected even the isolated tee. After the [body-side shoulder repair](../../characters/human/body/README.md), a targeted rerun of Alpine trail built 153/153, retaining the chest and both sleeves in original triangle order with outward winding. See [P02](../../../docs/PROJECT_ISSUES.md#p02) for local fit limits. These counts concern admission and geometry, not visual inspection of every preset. For visual review use the studio light, perspective and side views, human and Ash drake, with and without the pair. Browser preview checks inspected the two perspective views and item removal; full multi-view device acceptance remains open.

## Native Models review

![Trail • alpine gaiters · Summit · native Babylon HD](context-gaiters.jpg)

**Trail • alpine gaiters · Summit** · 39,324 triangles.

[HD settings and reproduction](../README.md#native-models-review)
