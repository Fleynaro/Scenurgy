# Ara body geometry authorship tools

[Engineering tools](../README.md) · [Character bodies](../../asset-packs/characters/human/README.md) · [Source receipt](../../asset-packs/characters/human/generated/provenance.json)

This offline converter extracts source positions, deterministic reduced meshes,
sparse body and facial morphs, and a skeleton/binding table from a pinned
Ara 3D Gen CLI archive. It does not run Ara or register a Models provider.
There is no dependency on the upstream application or its asset pipeline.

## Reproduce the committed source buffers

Obtain `ara3d-data-148b8dc2f639.zip` from the release URL in the source receipt.
Keep the archive outside the repository. Python 3.10+ and its standard library
are sufficient.

```sh
python3 -B tools/ara-geometry/convert.py /path/to/ara3d-data-148b8dc2f639.zip /path/to/new-output-directory
```

Use a new empty output directory, compare its generated modules and the source
receipt with `asset-packs/characters/human/generated`, and review any change
before replacing generated files. The [release licence](../../asset-packs/characters/human/generated/LICENSE.txt)
is tracked separately and must retain the exact archive member.

The reader checks the complete release SHA-256 and the four approved member
hashes before decoding geometry. The converter reads only the selected
MakeHuman base mesh, approved morphs and their index; no images, hair, clothes,
animation or upstream runtime code are copied. It works within the original
19,158 source coordinates (decimetres: +X anatomical left, +Y up, +Z forward).
Only the 13,380 visible vertices enter the body triangle streams. The other
5,778 points remain attachment and rig references. Endpoint-only reduction
keeps the source IDs at 26,756 / 12,400 / 4,800 triangles. The importer records
61 Scenurgy joint bindings, not a new game skeleton.

These tools remain offline. For the installed native character and its
builder, see the [character pack](../../asset-packs/characters/README.md).
