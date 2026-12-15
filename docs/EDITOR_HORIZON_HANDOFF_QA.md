# Native Far / Horizon handoff — stock editor visual witness

This is a **single-occurrence visual check**, not a change to LOD distances,
assets, collision, streaming or performance. Tested code: feature/urban-worlds
remote `ffb812ee9acb7e1aa4782b911f9de434aca215b8`, corresponding local commit
`757a981d657afd00e8a1e4b518d9d71052eed807`.

## Reproduction conditions

- Standard local Vite with the real `generation.html` editor, real Workers,
  standard Fly/Alt+W and Alt+S, and real WindowStream publication. No URL flag,
  staged replay, fake Worker or load/guard override.
- **Hillside homes**, seed 909, initial page center (0,3), default **3×3
  pages**, **Horizon Wide**, **native Geometry Far**, HD materials and hour 15.
  This is not the separate Single-page fixture. 112 Horizon cells admitted;
  actual Babylon.js WebGL2/SwiftShader, 1100 × 574 framebuffer, default Aerial
  FOV 0.73 rad (vertical).
- Three known candidate houses were evaluated in the initial scenery on fixed
  terrain-relative lanes. One of 18 lane samples met the central-plus-side
  sight requirement on both sides of the forecast seam. The selected owner
  was `["streets","South-hub","parcel",-1,2,"n",0]`, native page (-1,1),
  anchor (-26.8545, 4.3808, 208.9192), in metres. The other lanes were blocked
  by real trees. The GPU survey membership was matched by the submitted
  triangle triplets and enabled submesh ranges, not by mesh name alone;
  matching native parts came from the Worker and signed transform.

| Direction | Changed center | Real rendered eye x/y/z, m | Eye→front probe, m | Projected front width, px | Proven target exposure |
| --- | --- | --- | ---: | ---: | --- |
| Southbound | (0,3) → (0,2) | 8.303 / 7.126 / 368.645 | 158.51 | 44.72 | Horizon 20 target triangles → all 8 native Far components; central and both flank rays hit before/after. |
| Northbound | (0,2) → (0,3) | 15.243 / 7.340 / 397.468 | 188.16 | 37.67 | All 8 native Far components → Horizon 20 target triangles; central and one flank ray hit. The left ray was occluded by a tree. |

The consecutive submitted state records have the same camera pose within each
directional pair (not the same pose across directions). The forward before/after
PNGs are at that exact pose. The closest stored reverse before PNG is 0.56 m
earlier along the return path (z=396.924 vs 397.468); treat it as an adjacent
view, not a pixel-matched comparison. The target had no missing, overlapping
or partially enabled representation in the observed submitted states and did
not take the pre-commit early-facade path here. Signed eligibility at z<376
and z>392 follows the low-flight page rule; geometry actually changed at the
later observed poses above. Do not infer a per-building metric distance or
timing threshold from these two points.

The previous Snowbound (6225) groundward target was occluded in all tested
poses; the editor boot succeeded, but its visible LOD flip was **not observed**.
Neither check measures FPS, latency, mobile/RTX behavior, tree LOD, or house
appearance in all neighborhoods. The images show an actual material and
geometry change, not a claim of visually seamless LOD.
