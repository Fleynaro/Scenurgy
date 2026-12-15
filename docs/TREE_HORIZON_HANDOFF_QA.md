# Natural tree: stock editor Horizon / Far witness

Visual diagnostic, not a change to streaming, trees, materials or LOD. Tested
feature/urban-worlds remote **e9eaea627223e974e1332b62cb3531e59616f861**,
exact local twin **b42067c53e77b053171591253831862ce82c6a71**.

## Reproduction

- Start the checked-in Vite editor with **npm run dev**, open **generation.html**,
  select **Sierra Coast · island region** (seed **51719**) and set Page X/Z to
  **(−6, −8)**. Keep stock **3×3**, **Horizon Wide**, **Geometry Far**,
  **HD**, hour **15**. Real Workers and default committed-window streaming
  were used. No saved packet substitution, early façade flag, guard or radius change.
- Fly towards the negative Z seam, letting the centre commit **(−6, −9)**,
  then fly back. The forest plot is **Upper-pines**, not within a city or a
  yard; the chosen natural candidate was the exact ID
  **["plant",8,-86,-160]** owned by page **(−6, −10)**. Its soil socket was
  **(−686.1328, 61.9983, −1277.7604)** m. The Horizon stem origin and native
  socket differed by **0.00264 mm**. The real native Far draw contained the
  matching signed transform at thin-instance index **4**; the Horizon
  triangle range for that ID was absent there. Conversely, the enabled
  Horizon mesh contained all **32** triangles of that owner range on both
  survey visits and no resident copy was detected in either frame.
- To compare shape without changing distance, replay the diagnostic world
  eye **(−714.097263, 134.262944, −1024)**, look vector
  **(0.1068623, −0.2318491, −0.9668642)**, **0.73 rad** vertical FOV.
  The fixed pose used the genuine editor camera before and after each
  flight; it is not a supplied UI bookmark. The submitted Babylon
  WebGL2/SwiftShader framebuffer was **1100×574**. Eye to crown aim =
  **262.02 m** in the fixed comparison, not a LOD distance threshold.
  The direct light settings matched across all three captures. At the
  fixed pose the original Horizon and return PNGs were byte-identical
  (SHA-256 **2e2093487f292ab46376cce5eac8e9df39fde66026fc7d9ccd1aabaa876edf6c**).

| Same-pose projection | Horizon | Native Far |
| --- | ---: | ---: |
| Crown extent | 43.41 × 44.77 px | 51.81 × 58.37 px |
| Crown triangles (stem omitted) | 26 | 96 |
| Union of projected triangles | 1,018 px² | 1,885 px² |
| Projected coverage with cutout estimate | 1,018 px² opaque | 1,340 px² estimated |
| Above coverage divided by crown's projected bounding box | 52.4% | 44.3% |

Coverage projects the actual part triangles; the Native estimate samples
the original 256 px alpha atlas with its **0.34** cutoff at level zero.
This is not observed pixel segmentation or full GPU sampling: the model
does not account for occlusion, mipmaps, MSAA or shading. The actual
images show a larger, lower, less solid crown with visible branch
tiers; this is a **shape/density** difference as well as a finish change.
Terrain and neighbouring trees also change as the whole window moves, so
not every changed pixel belongs to this tree.

In the observed submitted flight states the centre changed from survey to
Native and back. The outbound Native draw was visible in the centre and
two of the three off-centre geometry probes. When the reverse publication
was sampled, terrain blocked all four lines of sight: that direction proves
a submitted Horizon range, not an unobstructed live visual transition.
The repeated fixed shot confirms its prior visible silhouette returned.
This is one tree, one preset and one hour, not a universal cutoff, a
continuous fade, a performance/mobile result or evidence for all trees.

## Separate issue: authored Tree pins

Automatic orchard and lawn trees can be represented if their stock fits
the [massing rules](../asset-packs/generation/urban/infill.ts) and
[Horizon projection](../asset-packs/generation/core/horizon.ts). An
authored Tree can follow a different path:
[projectRequired](../asset-packs/generation/core/placements.ts) draws the
admitted native occurrence, but the required-placement Horizon loop only
asks [skylineRecipe](../asset-packs/generation/resolver/buildings.ts) for a
building proxy. There is no Tree recipe on that path. This is a static
omission diagnosis, not a second image witness; it is not evidence of a
coarse silhouette on natural trees. No pinned, yard or vegetation
behaviour was changed.
