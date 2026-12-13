# Dog builder

[Animals](../README.md) · [Stride solver](../../animations/animals/quadrupeds/README.md)

Open `/models.html?model=animals%2Fdog`. The [builder and schema](index.ts)
define the exact ranges. Start at the 0.63 m Shepherd. Withers set physical
scale, back length scales the hip–shoulder interval, limb/paw size and rear
angulation alter actual joint centres. Other normalized values change the
brisket, croup, tucked waist, neck, head and [facial profile](details.ts).
The supplied reference suggested the erect dark ears, dark facial bridge,
pale eyebrows, tan cheeks, dense ruff and black saddle. This is a procedural
stylization, not reconstructed photographic fur.

Each breed is only a partial recipe. Try the Swiss Shepherd with the curled
tail of a spitz and a tracking harness. The independently optional collar,
weather coat and harness are integral skin surfaces; no external humanoid
equipment or scene entity is required. Packed sRGB knobs override pigments.
The pattern seed changes a bind-space field, never mesh ordering.
Near anatomy includes claws and teeth; mid removes the claws. Eyes use
the same ocular material, not fixed catchlight geometry. Far retains the silhouette, expression controls, all limb joints and
sole frames while simplifying rings, toes and teeth. Limits are recorded in
[anatomy](../anatomy/README.md).

The local Gallery test builds all three LODs of 40 breed examples plus a
fully outfitted working dog. It checks complete assignments and
seeks each layered score twice. Desktop Chromium software rendering was used
for an initial walking storyboard and panting portrait. Remaining validation
includes fine coat styling, precise fit through poses and physical devices.
The catalogue is a starting set, not an exhaustive breed registry.

## Gallery reference

![Shepherd dog: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=animals%2Fdog`): 21,760 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Dog · German Shepherd**

![Dog, German Shepherd, rendered in the asset inspector](../previews/hd/dog.jpg)
