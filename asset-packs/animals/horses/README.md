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

## Gallery anatomy

[Facial sections](profile.ts) run along the inclined forehead and muzzle.
The cheek skin above and below the jaw shares vertices all the way to the
corners of the mouth. Only the lips separate. The oral lining follows both
edges as the chin rotates about a point below the ear. `jawOpen` controls
the opening; `tongueOut` extends the tongue **only** in proportion to that
opening. Blink, head pitch and chewing can overlap. The bridle follows the
same section samples instead of assuming one fixed head size.

Adjust `headSize`, `bridge`, `eyeSize`, `ear` and the `blaze`/`snip`
markings independently. [The mane](mane.ts) drapes from a spline through
the actual withers, crest and poll. `mane` controls reach, `crest` controls
volume and `forelock` controls hair over the face. The shoulder and croup
have separate weighted pivots (`chest` and `pelvis`); the saddle and leg
roots retain their existing reference frame. These are Models changes.
World 1.0.0 keeps the original topology and rig for replay.

[The seam test](../../../tests/integration/assets/horse-profile.test.ts)
checks shared cheek indices and opposite edge incidence on the transferred
mesh at rest, partway open and wide open at all three LODs. It also exercises
a short, large-headed pony with a bridle and checks the original World rig.

## HD inspection

Actual Babylon.js Models renders in Chromium/SwiftShader at 1280 × 720.
Bay uses 26,194 / 7,772 / 2,262 model triangles at Near / Mid / Far,
excluding the landscape preview. Five model draws at Near; this is not
a mobile timing measurement.

![Bay in the shared landscape preview](gallery-reference.jpg)

![Resting muzzle, lateral eye, forelock and crest](portrait.jpg)

![Bay at maximum jaw opening with the tongue retracted](jaw-open.jpg)
