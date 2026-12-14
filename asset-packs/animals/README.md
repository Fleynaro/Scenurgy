# Procedural animals

[Pack index](../README.md) · [SDK](../../packages/asset-sdk/README.md) · [Animation authoring](../animations/animals/README.md)

The [installation](manifest.ts) exposes versioned animal operations. Each
[Gallery card](gallery.ts) calls its ordinary linked worker provider, never
a scene-specific impostor. Family modules own strict typed controls, morphology,
semantic occurrences, contact frames and examples. No animal is spawned merely
by installing this pack. [Anatomy](anatomy/README.md) contains the common
surface and construction tools. The animation pack consumes only SDK bind
skeletons and SDK motion requests, not these shapes or species names.

- [Dogs](dogs/README.md): digitigrade limbs, optional integrated clothing and a shaped face.
- [Horses](horses/README.md): equine anatomy, mane, tail, hooves, saddle and bridle.
- [Horse · imported](imported-horse/README.md): an independently fitted, continuous CC0 skin in Models.

- [Felids](felids/README.md): padded feet, facial whiskers and a programmable coat.
- [Ruminants](ruminants/README.md): split hooves, simple horns or branched antlers.
- [Birds](birds/README.md): wings, fan feathers, beak and walking legs.
- [Crocodilians](crocodilians/README.md): a broad stance, dorsal plates and a swimming tail.
- [Snakes](snakes/README.md): an axial chain, optional hood and rattle, and a forked tongue.

Use the ordinary models page and select **Animals**, then **Motion** for
layered scores, or **Animate** for a short clip and independent face controls.
For a local check use Node 22 and
`npx vitest run tests/integration/assets/animals.test.ts`.
Do not use a preview as evidence for World AI, collision in motion or mobile
performance. The kinematic body is a static trunk proxy; optical IDs describe
real draw ranges, not a new visibility solver.

## Live head steering

On the installed Models body use **Animate → Head direction** while paused
or playing. Turn and pitch are additive local offsets (±20° horizontally and ±12° vertically)
over the unmodified pose. Skin, fitted gear and expressions keep the same
skeleton. Changing direction is not a recipe edit, an eye target or pathfinding.
See the [host sampler](../../packages/asset-runtime/README.md) for signed input.

## Reviewing the moving rigs

The [integration matrix](../../tests/integration/assets/animals.test.ts)
discovers every registered builder and its compatible score provider.
Local verification included 90 parameter assignments at three levels,
four additional endpoint combinations per builder, repeated seek and
fixed-link checks and a small orthographic visibility probe of the indexed
bind surfaces. That independent probe tests range ownership and occlusion;
it is not a perception or recognition model. A bounded camera survey also
uses the indexed [skin envelope](../../apps/client/gallery/rendering/motion-bounds.ts)
rather than assuming the last joint is the tip of a feather or the nose.

### After generation: use Animate

Select a clip and scrub or play it on the existing skin, or choose a neutral
pose and vary either eye or the jaw. The tongue extension is a corrective
morph: open the jaw first, or use **Pant**. The eyes retract behind the lids
independently. For score-driven facial timing use **Motion**; **Animate** keeps
manual expression weights separate from its short skeletal clips.

The [retained pose check](../../tests/integration/assets/animal-retained-pose.test.ts)
reads indexed surfaces from Babylon at Near, Mid and Far for all eight cards.
It checks pause/seek, returns to rest, compatible pose restoration and
attachment fit. A dog's coat follows the body and its collar the neck; the
horse's saddle follows the trunk and its noseband follows the head. The
[Models browser check](../../tests/browser/gallery-animal-integration.spec.ts)
also compares HD dog and horse frames after a seek or expression reset.

To regenerate a review sheet, open the ordinary client on
`/models.html?model=animals%2Fbird&motion=1&capture=1`, then use
`await window.motionPreview.load("flap")` followed by
`await window.motionPreview.sheet("perspective")` in the browser console.
The return value is a PNG data URL. Use `snake`, `slither` and `top`
for a clear overhead view of the travelling wave.

Reviewed on desktop software Chromium: the walking Shepherd and a panting
close-up, a trotting bay, powered flight, the snake and low crocodilian
walk, plus a stag and tiger. The chest silhouette, coat projection and
overhead crop were revised after visual review. These are stylized assets.
Not every combination, expression and LOD has had manual art review.
Neither physically exact fur and clothing nor dynamic collisions are claimed.
