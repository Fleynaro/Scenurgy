# VAZ-2110 · panel provenance

The user supplied `lada_-_2110.glb` (SHA-256
`0e681207002b8fc7f72cd98c579464db3ed4ec5d01cf160cfe46852ecb63f744`).
The embedded glTF attribution identifies
[**Lada - 2110** by kostja334567](https://sketchfab.com/3d-models/lada-2110-cf0683a8d0e64d24a2d45e198c1320ad)
and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
These are the supplied file’s statements; they are not independent verification
of the rights chain. The original file and its textures are not bundled.

`tools/bake-vaz2110.py` accepts just that exact file and an output directory.
It selects exterior sheet islands, maps them to individual repair/impact/hinge
owners, transforms the axes to the vehicle frame, preserves the chassis datum,
mirrors a missing reversing insert and makes two reduced representations.
Only positions rounded to 0.1 mm, split normals and triangle indices survive;
there are no image pixels, UVs, scripts, clips, registration numbers or driver
data in `panels.ts`. The result is an adaptation, not a lossless GLB export.

At build time `formed.ts` fits those sheets to the production wheelbase,
changes the lip, ride and rocker offsets, then resolves paint and shading.
`stamped-shell.ts` mounts them on the current four-door saloon. The wheels,
mirror mounts, under-bonnet layout, cabin, service geometry, suspension,
controls and damage logic are native to Scenurgy. The five-door estate and
hatchback and optional two-door conversion still use their own lofts.
