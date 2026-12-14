# Ground-cover stock

[Nature geometry](../README.md) · [SDK](../../../../packages/asset-sdk/geometry.ts) · [Optical tests](../../../../tests/integration/nature/ground-stock.test.ts)

![The four original ground models at their reference level](stock.jpg)

Left to right: tuft, sedge, heath, outcrop. This compatibility sheet shows **existing v1**
stock without terrain; the normally buried crown is visible. For each entry in
`coverForms`, pass `coverGeometry(form, 0)` from
`@scenurgy/nature-pack/landscape` to the [Gallery viewer](../../../../apps/client/gallery/rendering/README.md)
as one white rough dielectric draw (roughness 0.9), using its positions, normals, colours
and indices. Captured with `createViewer` at 500², perspective, Day, no grid, Chromium/SwiftShader;
centred crops, independent framing, not a shared physical scale.

[Preparation](stock.ts) pins the instance-independent stock, not a player or
location. Its single root at (0,0,0) in metres sits at the surface attachment
point with Y up. The 0.66 m horizontal bound includes every bent tip; the
emergent sedge reaches 1.10 m. Burial at the base is intentional. Do not
infer mechanical support, collision or fracture from these visual envelopes.

## Reference and construction

These are artistic growth models, not photographs or species scans. The tuft
follows a fanned grass tussock, the sedge a green rush with an upright brown
spike, the heath a many-stemmed woody cushion, and the outcrop a tilted slab
with overlapping weathered flakes. [Geometry](geometry.ts) turns closed
sections in a positive-determinant frame. Each blade, culm, shoot, flower,
rock and spall has its own opaque surface. A closed basal crown joins grass,
rush and heath below grade. Linear colour channels and body reflectance are
separate from semantic part substance.

[Schedules](parts.ts) omit secondary lobes before reducing sections. A
four-sided blade fold retains opposite faces even at distance. No texture
opacity is needed to simulate gaps. Lower levels do not return absent part
hits. [Transfer](bind.ts) reconstructs the local slot intervals and refuses
cross-slot indices, padded buffers and detached radii before SDK validation.

Measured vertices / indexed triangles / bytes per generated stock draw:

| Form    | Near              | Medium           | Far           |
| ------- | ----------------- | ---------------- | ------------- |
| Tuft    | 196 / 336 / 9856  | 80 / 128 / 3968  | 17 / 22 / 812 |
| Sedge   | 191 / 330 / 9620  | 76 / 120 / 3760  | 21 / 26 / 996 |
| Heath   | 308 / 472 / 15152 | 106 / 160 / 5200 | 19 / 26 / 916 |
| Outcrop | 88 / 160 / 4480   | 28 / 44 / 1384   | 7 / 10 / 340  |

Run `npm exec -- vitest run tests/integration/nature/ground-stock.test.ts tests/integration/nature/tree-stock.test.ts`.
The [shared witness](../../../../tests/integration/nature/stock-witness.ts)
measures directed closure, positive per-part volume, actual intersections
back to the first part and foreground crossings at real stock coordinates.

In a local Babylon WebGL review (four models × three levels × six camera
angles), the first shrub read as individual balls on thin sticks. The revised
near stock lowers and widens the woody cushion, adds separately pickable new
shoots, and gives the rock a canted slab and bedding. The far-tier shrub still
has an angular crown at inspection distance and the coarse tuft has two folded
blades. These are distant silhouettes, not a promise of close-range botanical
fidelity. There is no wind response or subsurface scattering in this stock.
