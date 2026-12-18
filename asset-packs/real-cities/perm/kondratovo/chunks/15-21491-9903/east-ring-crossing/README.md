# Eastern Sadovoe crossing, distinct from the market

The in-game source line `9072552` at E430 m was previously retained as
a schematic axis because the available views did not establish its paint.
The newly checked local 2025 near panorama
`1408452764_649035640_23_1759225433` shows worn white and double yellow
residue, a paved southern path, and a bare-ground approach at the other
end. The long shots `1408455967_649035932_23_1759225428` and
`1408449710_649035381_23_1759225438` show the same crossing from opposite
directions. The August 2023 southern shot is a curb/path comparison
only; no 2023 markings or furniture are emitted.

The existing 6.5 m road `11852634` and the separate footpaths
`14227917` / `5923557` retain their source geometry. The south surface
joins the original 1.6 m paved walk to the street, adds 8.45 m² of bare
roadside asphalt margins and 0.899 m² of tapered walking lip; authored
triangles exclude the actual road, walk, green and parking inventory.
Curb details stay to the sides at the observed asphalt entrance.
The northern curb remains a normal step, not an invented accessible ramp.
The photograph shows dirt beyond it; this module adds no paving there.
The underlying generic archival walkway material remains unchanged.

The visible seven white bars and three paired yellow remnants are fitted
against the original centreline in ENU metres. Runs clipped or worn in
the 2025 public perspective are not expanded into pristine uniform paint.
Every stripe is trimmed to real pavement and clears the new curb mesh.
This is a local appearance fit, with approximate relief height, not a
survey or statement of present-day traffic/parking conditions.

For full Detail call `drawEastRingCrossing(draw, tiles)`; in runtime
cells call with the original clipped tiles and actual cell key. Suppress
only `eastRingCrossingId` in the detail archive's crossing axes set.
The paint and south walk belong to `x4-z-5`; the north curb belongs to
`x4-z-4`. No source archive, owner positions, lane colliders or other
crossings are changed. Signs, carts, occupants and hidden entrances are
intentionally absent.

Near uses small identified curb joints and the same continuous surfaces
and openings as Mid/Far. Street meshes are grouped by procedural material.
The geometry matches from full and clipped payloads at the specified cells:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/east-ring-crossing/compile.py --check
    npx.cmd vitest run tests/unit/real-cities-east-ring-crossing.test.ts
