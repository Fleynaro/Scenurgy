# MTT stock compiler

[Tools](../README.md) · [Builder and reproduction](../../asset-packs/star-wars/vehicles/ground/mtt/README.md)

The transport owner provided a ZIP with two OBJ surfaces. Keep the raw archive,
material files and images outside the repository. Only the owner's pinned input
works with this compiler: **5,274,243** bytes, SHA-256
`74ff847177972e637f4d28a57bba2ae91b85aeb068682d4333012d536550cc74`.

Run [extract.py](extract.py) with Python 3.10+ and the unmodified archive.
It works offline with the standard library and reads just the two known OBJ
members as ASCII from memory. It does not extract paths, read MTL directives,
invoke a DCC program, embed images, or dereference URIs.

```sh
python3 -B tools/mtt-remake/extract.py "/path/to/MTT - Multi Troop Transport.zip" /tmp/mtt-stock.ts
cmp /tmp/mtt-stock.ts asset-packs/star-wars/vehicles/ground/mtt/stock.ts
```

1. Rotate the author's −Z front to +Z (invert X and Z together) and fit
   to the deck drawing's 14.4 × 10.30 × 35.94 metre box at Y = 0.21.
   Transform split normals by inverse transpose, not as position vectors.
   The first Models preset restores the measured aspect ratio at 35.94 m.
2. The two files have aligned corner indices. Of 9,132 face records, 4,779
   are repeated-index strip connectors and have no area; 4,353 are triangles.
   Flood-fill on six-decimal positional keys, without changing draw indices.
   Lexicographically order 60 connected components, then split the connected
   shell by station, height and side. Do not reuse those component labels
   on another source.
3. Reserve the independently surfaced hatch. Remove 21 sealed backing
   triangles from the hull only. Keep the cut and dome boundary loops for
   the procedural lining and reverse face. The directory maps the remaining
   4,332 source triangles to 78 part/finish ranges. A range is not a draw.
4. The passive stream is 4,820 little-endian position/normal Float32 sextets
   followed by Uint16 index triples ordered by directory. Its 141,672 bytes
   hash to `031637a0b4ac6999202e0ea78d7bfdfb55e042dcb0ebd6bd4394ec2d57aee528`.
   The runtime builds apertures, service fittings, finish ranges, normals,
   articulation and deck contacts from the current recipe; it has no archive
   parser, downloaded textures or source-file dependency.
