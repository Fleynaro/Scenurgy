# Household geometry quality

[Geometry reviews](../README.md) · [Indoor props](../../../asset-packs/indoor-props/README.md)

These are matched Babylon frames from the local [review plan](plan.json). Both
views stay at Near, with HD materials and the same camera and lighting.
The Ultra examples change the actual rolled shapes, not the textures.

- Blender: [Standard](blender-standard.jpg), [Ultra](blender-ultra.jpg)
- Washer: [Standard](washer-standard.jpg), [Ultra](washer-ultra.jpg)

Run the plan from the repository root, choosing your own output directory:

```sh
node tools/provider-fixtures/asset-review.mjs /tmp/indoor-geometry-review docs/geometry-quality/indoor-props/plan.json
```
