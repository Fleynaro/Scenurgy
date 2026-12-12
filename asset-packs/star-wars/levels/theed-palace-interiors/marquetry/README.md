# Pavement and radial inlay

[Room views](../README.md) · [Parameters](../controls.ts) · [Generator](index.ts)

Call `buildPalaceComponent("pavement", lod, controls)`. `width` and `depth` bound the floor at Y=0. `tileCount` divides the width, `diamonds` sets the nested border count, and `rings`, `sectors` and `medallion` set the radial bands, angular divisions and occupied fraction. `floorColor` and `inlayColor` are separate finishes.

Boundary rays partition the slab into adjacent planar polygons, including rectangle corners, instead of overlaying coplanar decals. Ornamental subdivisions simplify independently of the continuous contact floor.
