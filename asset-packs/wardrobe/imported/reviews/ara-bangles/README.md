# Right wrist bangles

`wardrobe.ara-bangles` is one detachable accessory made of three
original loops on the anatomical right wrist. It keeps 960 authored
quads (1,920 triangles), the original periodic UV chart and no
body-deletion mask. Its native wrist binding follows the current body;
the original export has no rig for these loops.

Source: pinned [Ara wrist exporter](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/core/garments/wrist.ts) and its
[character-export license](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE). The local
[source record](../../bangles/generated/source.json) contains the precise
export fingerprint and geometry counts. Finishes are procedural controls
on the same mesh, not copied appearance maps.

![Right wrist bangles on six native character builds and in two walk frames](./ara-bangles-native-six.jpg)

These are actual Models captures at Near / HD with studio light,
using the released crew-neck T-shirt and tailored shorts. The standing
row shows six different body profiles. The right-side closeups use
`promenade` at 0.25 s (athlete) and 0.75 s (full). In Models, replacing
bangles with gloves or undoing that action leaves the T-shirt and shorts
in place; the accessories are not worn together.

The geometric test recorded no crossing with exposed skin or with the
companion garments in the sampled cases. This does not require a tight
wrist fit and does not guarantee clearance in every pose or outfit.
See the [native wrist-pair geometry and surface test](../../../../../tests/integration/assets/ara-native-wrist-pair.test.ts).
