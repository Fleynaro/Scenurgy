# Horses and compatible equids

[Animals](../README.md) · [Shape and costs](../anatomy/README.md) · [Gait](../../animations/animals/quadrupeds/README.md)

Visit `/models.html?model=animals%2Fhorse` for the bay horse or try the
fully equipped Trail mount. [The family provider](index.ts) uses withers
in metres, normalized conformation, head and hair controls and packed
sRGB pigments. Each example is an editable partial assignment; for instance
a pinto coat, dark points, short mane and a tall saddle can be recombined.
The supplied reference suggested a rising crest, bay pigment, dark distal
limbs and a mane falling to one side. Scaled neck landmarks support an
elongated facial profile and lateral eyes rather than a widened canine face.

Individual mane locks, muzzle, nostrils, hoof shells and integral
[tack](tack.ts) generate named optical ranges. A saddle contributes a
mount frame at all distances. The cloth, bridle and saddle are independently
optional and need no humanoid wearable pack. Mid and far cull individual
locks and stirrup details while preserving anatomical joint identity.
The common four-link foot solver uses measured equine proportions.

The animal integration test builds ten assignments across three LODs and
checks skin, semantic verification, expression channels and decreasing
triangle counts. A 20-frame diagonal-trot contact sheet was inspected
on software Chromium. This is procedural art, not a veterinary simulation;
the saddle frame is not rider balance or live cloth collision.

## Gallery reference

![Horse: actual Models capture](gallery-reference.jpg)

Default editable preview rendered in Chromium/SwiftShader (`/models.html?model=animals%2Fhorse`): 20,660 display triangles. This is reference imagery, not a mobile measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Horse · Bay**

![Horse, Bay, rendered in the asset inspector](../previews/hd/horse.jpg)
