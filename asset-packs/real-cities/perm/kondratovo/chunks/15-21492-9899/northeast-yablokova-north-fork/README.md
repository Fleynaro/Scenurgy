# North Yablokova fork — first pass
Coordinates are WGS84 local ellipsoidal ENU, not manually drawn placement. This package continues the existing 7678982 cap and keeps the neighbouring 12052608 source axis, its measured source endpoint and the actual fork on the next leaf. The two road IDs change in tile 9899; only the 4 cm offsets between the matching clipped axis ends are closed. The class-7 road widths are consistent schematic widths, not surveyed curbs or verified asphalt.

A connected public footway reaches the mapped park-path end, with nearby vegetation taken from the archived polygon. Street furniture, photos, new street branches, inferred parcel access and signs are intentionally absent. 7940052 ends at the original surveyed node E1230.2806/N2007.6327 for this package, not at a proven road end. The confirmed west branch 12096869 is independent future coverage and is not constructed here.

Each imported source group has its own builder and exact source footprint/height. The two tile-cut groups 1579941013 and 1579941073 are held back rather than rendered as two separate buildings. No verified facade claims or invented height/roof pitch. The package uses neutral shells in Near/Mid/Far and outline-only in overview. Roads and pathways remain when Archive Buildings is off. Only derived scene code and model geometry belong in Scenurgy, not the MapToGame pages or photos.

`python compile.py --check` validates the derived bake from the versioned placement receipt.
