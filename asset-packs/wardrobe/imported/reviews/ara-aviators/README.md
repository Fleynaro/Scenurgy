# Ara Aviators · optical accessory

Picker ID `wardrobe.ara-aviators`. Installs in `body:eyewear` on
`ara-native` characters. This is one independently removable accessory,
not part of a head, outfit or hairstyle. The user's body geometry and
its visibility mask are unmodified.

## Source and geometry

[Original Ara 3D Gen generator](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/core/garments/beach.ts)
at [dffcad4e](https://github.com/olatunde85/3d-gen/tree/dffcad4e301f887a38b9631360f476deb87a7da3)
exports this accessory as **Aviators frame** and **Aviators lenses**.
The [upstream MIT and explicit character-export grant](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE)
applies; this is **not** a MakeHuman CC0 proxy. No GLB, model texture,
body mesh, binary editor or Ara runtime is loaded.

The offline [admission tool](../../../../../tools/ara-wardrobe/install-original-aviators.py)
requires both the original compact streams and the original optical
registration. It rejects alternate or changed inputs. See
[the manifest](../../generated/aviators-provenance.json) for revision,
hashes and exact index ranges of each independent section. The neutral adult
export authoring frame uses metres, +X anatomical left, +Y up and +Z
toward the viewer. We preserve original winding, continuous ring UVs
and 2,040 nonzero source triangles. The only faces omitted are the 32
frame and 96 lens zero-area pole triangles. Smoothing can split normal
vertices but does not add faces. The same source is used at every body
shape and LOD. There is no low-poly duplicate.

| Native draw | Triangles Near / Mid / Far | Surface |
| --- | --- | --- |
| frame | 1,368 / 1,368 / 1,368 | both rims, original temples, bridge, top bar and pads |
| lenses | 672 / 672 / 672 | both teardrop lens discs |

## Editable finishes

| Field | Range | Default | Meaning |
| --- | --- | --- | --- |
| frameTint | RGB 0–0xffffff | 0xd8b25a | Metal finish |
| lensTint | RGB 0–0xffffff | 0x3b2a1c | Transmitted colour approximation |
| lensOpacity | 20–100% | 88% | Surface opacity, not exposure |
| frameRoughness | 11–95% | 25% | Frame roughness, not reflection intensity |

Original Aviators, Graphite and grey, and Brushed steel are editable
material presets, not shape variants. No random seed changes the source.
Only live renderer illumination is used. Glass tint and the metal are
uniform physically based finishes with native UVs and a constant white
albedo texel: increasing the viewer texture setting does not invent
image detail. No refraction simulation, articulated folding, destruction
or independently simulated lenses are provided.

## Placement

1. Read the two measured eyes for a common horizontal axis, then project
   the morphed face and ears into its orthogonal frame. Adapt width to
   pupil spacing; preserve the lens-to-rim relationship. Derive front
   clearance from the upper nose, brow and cheek surfaces.
2. Register the original hinge and bridge ends to the rim centreline.
   Fit each original pad using the local nose surface, separately per
   side, preserving its near-skin contact. The forward pole of the same
   mesh enters the rim.
3. Route each of the four original temple rings over the wearer's upper
   ear and behind it. The swept envelope uses the actual ear and head
   triangles. Only the existing four ring transforms change. Their rest
   normals follow the local bend.
4. Bind once on composition to the existing 61-joint rig's head. There
   is no per-frame fitting or attachment to a camera. Changing a finish
   leaves geometry invariant. Unequipping is a new outfit composition.

This is bounded work linear in the number of relevant face/ear triangles
for the fixed accessory. It is not a general solver for all head types.
Unsupported eye spans (<72% or >134% of reference), incompatible ear
placement or missing landmarks fail the fit rather than deleting
anatomy or fabricating geometry.

## Re-admit an identical offline export

At the repository root, use the exact pin-matched local **accessory**
export and a fresh output path. This extracts only the indexed vertices
used by the two source materials, even if they share a larger accessor.
Neither the editor nor export is needed by a player or preview.

```sh
python tools/ara-wardrobe/extract-aviators.py ara-aviators.glb d080fad345d6d2a5b4635e06dbfe98d25fcb20c8bb71ef849bc12ce3f8bf8483 aviators-compact.json
python tools/ara-wardrobe/install-original-aviators.py aviators-compact.json tools/ara-wardrobe/ara-aviators-reference.json verified-output
```

## Verification

```sh
npx vitest run tests/integration/assets/ara-original-aviators.test.ts tests/integration/assets/ara-wardrobe-source.test.ts
```

<!-- ara-comparison:ara-aviators -->

![Original Ara Aviators in a three-quarter view on six body builds](../ara-aviators.jpg)
![Original Ara Aviators in profile on the same six body builds](../ara-aviators-profile.jpg)

**Capture conditions.** Same six adult builds and original outfit in
both contact sheets. Eye spacing, ears and nose width also vary. The
Models preview uses the native outfit, its own 61-joint skin and a
fixed Studio light in Near / HD. Idle is paused at 0.24. The camera
is offset from the measured glasses, not fit to the head outline:
one fixed distance and field of view per sheet. Each panel is the
central 720 × 720 of a 1,280 × 720 native preview, with no material
or lighting retouching. [Exact settings, camera and image receipts](frames.json).

Finite triangle measurements supplement the portraits. For these six
Near bodies the skin did not cross the frame or lenses, including the
rear portions of the temples. Each original pad is within 0.8 mm of
the skin. A sampled surface on each temple is within 2 mm of its ear;
the test checks both ears independently of the nose. The terminal ring of
each arm has a surface witness within 3.5 mm of the scalp or ear. It also checks
physical continuity with the rim at hinges, pads and the double bridge.
These are attachment checks at the given body shapes, not guarantees
for every extreme slider combination. The separate motion witness
checks that the fitted frame transforms with the head rather than
stretching. This is not an all-clips motion review.


[All original items](../README.md)
