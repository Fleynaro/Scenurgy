# AAT surface survey

[Tools](../README.md) · [AAT builder](../../asset-packs/star-wars/vehicles/ground/aat/README.md) · [Artwork credit](../../asset-packs/star-wars/vehicles/ground/aat/LICENSE.mesh.md)

The handoff is a neutral, static surface instead of the original scene. The extraction is offline only. Models never needs the GLB, an image, a GLTF loader, a network service or Python.

## Regenerate

Use Python 3.10+ (standard library) at the repository root. Supply the exact owner-provided file, **not** an arbitrary file exported by an editor. An export may change indices, split normals, the bind transform or island order.

```sh
python3 tools/aat-survey/extract.py /path/to/-star_wars-_aat.glb asset-packs/star-wars/vehicles/ground/aat/stock.ts
npx vitest run tests/unit/aat.test.ts
```

The accepted 4,874,800-byte container has SHA-256 `8b8e4ed376521745f8aec164ab369d308f0c7cc0b134b86f20bf0ec6912624da`. Keep it outside the checkout. Hashing reads the whole file; the geometry pass decodes only positions, normals and indices of four meshes. It does not decode source images, texture coordinates, materials, animation tracks or screenshots.

## What changed

- Split the original 14,762 triangles into ownership groups by welded connectivity. The 0.1 mm key groups coincident corners only for labels; coordinates and normal seams are not welded.
- Keep 14,669 faces uncut. Clip the remainder around the roof opening and deck passage. Preserve the original dome as a separate movable cap. The builder supplies a layered surround, seal, steps, ladder and interior. Do not expect a byte-identical count after polygon clipping and retriangulation.
- Store indexed geometry in independent compressed visibility tiers. Distant views drop entire secondary pieces. Positions stay float32 and normals are quantized for storage. At runtime the builder generates material coordinates, restores transformed normals and falls back to a face normal where a very sharp edge would invert shading.

To revise another source file, repeat the topology survey, update the label map and verify the openings at every distance rather than weakening the digest guard.
