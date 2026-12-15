# Animal motion

[Animations](../README.md) · [Asset rig](../../../packages/asset-sdk/rig.ts) · [Quadrupeds](quadrupeds/README.md)

The [score compiler](score.ts) reuses the same typed, bounded motion decoder,
timing, synchronization, deterministic authored values and geometry math as
human animation. Providers advertise compatible rig landmarks; rendering
does not dispatch on species. Local pose, additive oscillation, impulse,
relative root paths and facial layers combine with an anatomy-specific gait.
Unsupported constraints are rejected. A sample is a pure function of its
absolute cursor. [Inspector clips](index.ts) resample the first three looping
scores onto the actual bind skeleton. The separate Motion editor preserves
the original score with expressions and diagnostic markers.

[Avian movement](./birds/README.md) includes flight and foot contact.

[Snakes](./snakes/README.md) motion layers.

[Crocodilians](./crocodilians/README.md) motion layers.

## Walking as a whole body

The [grounded stride](balance.ts) measures each bind pose once. One phase clock
drives a shared belt speed, separate fore/hind loading, shoulder and hip
pitch, lateral roll, compression and a delayed head nod. Narrow upright
rigs rise over the supports; sprawling rigs yaw more and lift less. Birds
use the same balance model with one pair of alternating feet. Optional
`chest` and `pelvis` skin joints twist independently around the trunk;
the parent of a limb still owns its attachment. We move the body **before**
solving the limbs back onto their planted targets. The exact pose and
support claims are independent of playback order.

![Twenty phases of a horse walking, viewed from the right](horse-walk.jpg)

Babylon motion preview, right side, one cycle on the Models horse. To
recapture, open `models.html?model=animals%2Fhorse&motion=1&capture=1` at
465 × 350 CSS px (1×), load `walk` with `window.motionPreview.load`, then
await `window.motionPreview.sheet("right")`. The last pose closes the loop.

The editor samples the score directly. Models uses `locomotionClips(rig)`
for native playback: 96 intervals per balanced gait, 32 for gestures.
The registered World v1 builder retains the original 32-interval clips and
fixed-body stride for byte-compatible replay. Neither mode simulates terrain
or autonomous travel. [Contact tests](../../../tests/integration/assets/animal-balance.test.ts)
reconstruct the pose from the emitted local transforms, check planted soles
and exercise layered poses, fades, different scales and reverse playback.

## Rigid four-beat gait

[Mechanical motion](mechanical.ts) accepts four full Hip → Knee → Ankle → Foot
chains. It is selected by joint capabilities, not by a species or model check.
It shares the animal motion editor, seekable layers and two-link solver.
Its support point is the pad centre on the floor: stance anchors live on a
virtual belt measured by integrated speed. Only the recovery leg interpolates
between anchors. Every ankle counter-rotates to restore its sole's orientation.
The [AT-AT](../../star-wars/vehicles/ground/at-at/README.md) also samples this
motion in place for Models. Travel in a scene is a separate root transform.
