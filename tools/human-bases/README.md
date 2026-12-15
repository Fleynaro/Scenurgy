# Rebuild the two adult reference cages

[Tools](../README.md) · [Character base data](../../asset-packs/characters/human/base/README.md) · [Surface registration](../../asset-packs/characters/human/base/REGISTRATION.md)

[extract.py](extract.py) is an **offline authoring tool**, not a worker,
server or client dependency. Use Blender's bundled Python, not a local
`bpy` pip installation. No environment variables, add-ons, network access,
project settings or renderer are needed to run extraction.

## Source and reproducibility

From the Blender Foundation's [demo files, Assets](https://www.blender.org/download/demo-files/#assets)
choose **Human Base Meshes v1.4.1**, by Blender Studio and community
contributors, [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
Use the archive's `human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend`.
Do not commit the archive, thumbnails, original .blend, or generated images of the source.

| Input or result | SHA-256 |
| --- | --- |
| ZIP | `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515` |
| .blend | `3c121505651140ceb4d69fd1d8923f7788ffadd81672f5be14845a5f2c75c137` |
| decoded cage bytes | `6ba11467822c757277a95ac653570d248038cc2bcfe646fdd882f086e155fd84` |

Verified with Blender 4.3.2. Run from repository root with a fresh temporary
directory. Check both files against the committed outputs before changing the
builder. File comparisons below assume LF checkouts.

```sh
base=asset-packs/characters/human/base
out=$(mktemp -d)
blender --background --factory-startup --disable-autoexec -t 2 \
  --python-exit-code 1 --python tools/human-bases/extract.py -- \
  /absolute/path/to/human_base_meshes_bundle.blend "$out"
cmp "$out/cage.ts" "$base/cage.ts"
cmp "$out/distal.ts" "$base/distal.ts"
npx vitest run tests/unit/human-studio-stock.test.ts tests/integration/assets/human-studio.test.ts
```

The script checks the file hash **before** selectively appending
`GEO-body_male_realistic` and `GEO-body_female_realistic` through
`bpy.data.libraries.load`. It starts from a factory scene rather than opening
the entire bundle, does not execute embedded scripts and does not bake
modifiers, poses, lighting or textures. It writes only two TypeScript data
files to the specified existing directory, replacing those names there.

Different polygon iteration orders are valid; different oriented face
sets, duplicate/open edges, extra UV splits, or changed packed coordinates
are not. Any mismatch is a review failure, not a request to guess a nearest
vertex. A new source release needs a new versioned registration, refreshed
landmarks, fitting checks, wardrobe tests and review of previously installed
editions. Regenerating cage files alone does not rebake the measured
[projection tables](../../asset-packs/characters/human/base/projection.ts).

## Optional direct-topology comparison

From repository root, run `python3 tools/human-bases/retire.py` with NumPy to
rebuild the [Studio mesh card's](../../asset-packs/characters/human/native/README.md)
Mid and Far index stream. [The compiler](retire.py) verifies the packed reference
hash before editing the generated file. It collapses only linked edges, checks
the orientation of the affected fan on **both** endpoints and their midpoint,
and never samples a procedural substitute or reorders the original vertex IDs.
No Blender or Python dependency enters the application.
