# Leather gloves

`wardrobe.ara-gloves` is one detachable pair covering both hands.
It keeps 3,396 authored quads (6,792 triangles), the original periodic
UVs and the signed hand-coverage data. A fitted native pair is reused
across the six profiles; no size copies or imported texture maps.

Source: pinned [Ara wrist exporter](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/src/core/garments/wrist.ts) and its
[character-export license](https://github.com/olatunde85/3d-gen/blob/dffcad4e301f887a38b9631360f476deb87a7da3/LICENSE). The local
[source record](../../gloves/generated/source.json) contains the precise
export fingerprint and geometry counts. Finishes are procedural controls
on the same mesh, not copied appearance maps.

![Leather gloves on six native character builds and in two walk frames](./ara-gloves-native-six.jpg)

These are actual Models captures at Near / HD with studio light,
using the released crew-neck T-shirt and tailored shorts. The standing
row shows six different body profiles. The right-side closeups use
`promenade` at 0.25 s (athlete) and 0.75 s (full). In Models, replacing
bangles with gloves or undoing that action leaves the T-shirt and shorts
in place; the accessories are not worn together.

The finite-triangle test recorded no exposed-skin crossing in the
six Near bind and sampled walk profiles. The reference bind reported
24 shallow contacts at Mid and 12 at Far; the test recorded no deep
penetration or contact with adjacent clothing in those samples.
Mid/Far cuffs were also viewed in Models. This is a bounded fit check,
not a guarantee for every pose, body or layer combination.
See the [native wrist-pair geometry and surface test](../../../../../tests/integration/assets/ara-native-wrist-pair.test.ts).
