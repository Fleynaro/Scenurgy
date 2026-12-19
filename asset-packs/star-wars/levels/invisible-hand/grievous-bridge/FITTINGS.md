# Grievous bridge instruments and furniture

The room contains 35 physical source objects: 14 floor console banks (064–073, 075–078), four suspended radars (079–082), three overhead pilot arrays (083–085), six small displays (086–091), seven operator seats (093–099), and the command throne (100). The console banks slope up toward their operators; the suspended radar faces incline _down_. The arms of the three overhead arrays are different lengths. The aft throne with its canopy and dais is 3.375 m long. No other ship room or ship controls are changed by this builder.

`buildGrievousFittings(lod, style?)` fabricates in the same room-local frame as `grievousReferencePoint`. Live rendering needs neither the reference file nor any source texture. Eleven reusable construction patterns stamp and mirror measured cutting profiles, preserving the original diagonal mounts rather than rounding them onto a new grid. Artist-editable screen code supplies the readouts, graduations, and thin amber lenses. The original bitmap UI is **not** reproduced pixel for pixel. Screen and paint overrides never change the placement or silhouettes; glow can be set to zero. Picking a batched triangle returns its individual `grievous.fitting.<family>.n<source>.<physical-surface>` owner and material slot.

| Distance | Triangles, furniture only | Draws / material batches |
| -------- | ------------------------: | -----------------------: |
| Near     |                    11,278 |                       15 |
| Mid      |                     8,905 |                       15 |
| Far      |                     7,917 |                       12 |

Windows Babylon / WebGL screenshots were checked through the native `createViewer` renderer on all three levels. The original seating, bezels, monitor support silhouettes and physical slots survive Far; individual tiny traces and keys do not. This checks appearance and geometry, not mobile frame time, collision, operation of the instruments, or a full gameplay walk-through.

## Verification

- `node node_modules/vitest/vitest.mjs run --config asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings.vitest.config.ts --minWorkers=1 --maxWorkers=1` (or call Vitest on the named file). Includes actual source bounds/floor datums, screen normals, semantic ranges, thin lens coverage and positive-area triangles for every LOD.
- Optional independent source fit, without writing any output files: `python asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings-proof.py <reference.glb>`. Uses NumPy and the checkout’s esbuild. Samples vertices, edge midpoints and centroids against closest triangle surfaces **in both directions**, excluding the newly drawn submillimetre graphics. On the supplied reference: 55,560 samples, p99 0.1003 mm; worst observed 0.2967 mm, on console 069. These are sample distances, not a guarantee of absolute similarity at every point.
- Optional re-survey after an intentional reference change: `python asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings-survey.py <reference.glb> asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings-profiles.ts`. Offline authoring dependencies: NumPy and Shapely 2.1+. It stores only physical datums, patch outlines, and their installation recipes. Do not commit the reference GLB, its images or local QA intermediates.
