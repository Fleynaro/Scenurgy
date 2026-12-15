# AT-TE Walker

![AT-TE, Republic finish in Models](near.jpg)

[Ground vehicles](../README.md) · [Models card and public API](index.ts) · [Controls](parameters.ts) · [Source licence](LICENSE.mesh.md) · [Offline compiler](../../../../../tools/at-te-remake/README.md) · [Checks](../../../../../tests/unit/at-te.test.ts)

Open **Models → Star Wars → AT-TE · Republic walker**
(`/models.html?model=star-wars%2Fat-te`). In the rig preview choose
**Action · six-leg walk**. Play, pause, change speed or scrub the full 20 s.
The neutral pose and first walking pose are different. Switching back to
the unposed skeleton returns the mechanism to its inverse-bind rest.

The [Databank name](https://www.starwars.com/databank/at-te-walker) identifies
the vehicle; its shape and walking data come from
[AT-TE Walker (Animated)](https://sketchfab.com/3d-models/at-te-walker-animated-81ef81cf6c554055b741b43a1a08d69f)
by [R3negadeAidan](https://sketchfab.com/R3negadeAidan),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We adapted the
skin, motion and geometry to the native viewer, annotated parts, derived
distance tiers and generated new coatings. No supplied textures are used.

## What moves

The authored animation is an in-place walk. Outer legs repeat approximately
every four seconds; the middle pair takes approximately five. The common
cycle lasts **20 s**, not a single front step. The clip retains the source's
subtle shift between the last frame and the first, rather than hiding the
join by deleting a footfall. It is not a root-motion controller.

```ts
import {
  atTeWalk, buildAtTe, describeAtTe, originalAtTeAction,
} from "@scenurgy/star-wars-pack/vehicles/at-te";

const options = { seed: 182, scale: 1.1, stripe: 0x305880, repeat: 2 };
const model = await buildAtTe(0, options, "hd");
const walk = await atTeWalk(options);        // native MotionClip only
const action = await originalAtTeAction();  // original glTF sampler arrays only
const facts = await describeAtTe(options); // parts, colliders and supports
```

All 124 joints keep their parent and original index in right-handed metres
(+Y up, +Z front). Simplified labels remove the exporter's suffixes and
standardize rear and middle foot names. The two original draw splits form
one shared skeleton, including the six independent toe and ankle chains.
Rig selection does not depend on a four-legged animal solver or a human rig.

[The motion adapter](rig.ts) converts the separate Action archive's 119
rotation and 115 translation channels to 121 native joint tracks. For
absolute bind orientations P (parent) and C (child), use P · R(t) · C⁻¹
and P · (p(t) − p_bind) respectively. Rigid changes of basis preserve
quaternion SLERP and vector interpolation. **Do not** derive rest transforms
from the node defaults: those already include a walking pose. Each source
clock starts at 0.04 s. The native clock duplicates its first value at
zero to retain glTF's initial hold, then uses the real times, including
uneven gaps. The separate `originalAtTeAction()` export keeps all 150,928
original output samples and all 355 clocks without that extra hold.
The 121 scale channels have less than 2.1 parts per million deviation
from unity. The archive keeps them, but the rigid player does not apply
them. The [test](../../../../../tests/unit/at-te.test.ts) compares native
Babylon bone matrices and skinning to a full glTF reference including scale.

## Adjustable palette

There is no hidden variant switch. The four editable examples are Republic,
Cold weather, Ochre basin and Naval yard. Shape and gait proportions are
fixed by the source; uniform size changes all dimensions and offsets together.

| Inputs | Meaning |
| --- | --- |
| `scale` | 0.32–2× rest dimensions, translated keys, focus and proxies |
| `seed` | 0–65535, deterministic paint repair, streaks and chips |
| `armor`, `stripe`, `frame`, `joint`, `glass`, `marker` | Six 24-bit RGB tints for plate, marking, links, bearings, visor and marker lenses |
| `bandWidth`, `offset`, `repeat` | Width 0–1, shift −0.45…0.45 of a tile, 1–4 repetitions; zero width removes all markings |
| `accent` | 0–1 marking strength on leg guards independent of the body |
| `jointWear`, `dust`, `rain` | 0–1 edge wear, low-surface dirt and paint runoff |
| `contrast`, `gloss`, `pitch` | 0–1 plate variation and clear finish; 0.55–1.6× plate spacing |
| `glow` | 0–3 marker emission, not a projected light |
| `lod` | Near / Mid / Far in Models; `buildAtTe` takes 0 / 1 / 2 |

The [paint generator](paint.ts) uses two bind-space charts: 8 m hull
panels and 4 m leg panels at scale 1. Dominant triangle orientation controls
the projection. Both charts are attached to the skinned vertices so moving
a foot does not slide its finish. No scene light, reflection or shadow is
baked. Eco, Standard, HD and Ultra request 128, 256, 512 and 1024 pixels per
chart edge respectively. Device geometry Eco caps Near at Mid independently;
higher budgets cannot invent extra source polygons.

## Ownership and cost

[Construction](construction.ts) gives the 527 source islands stable
surfaces split by owning joint and finish. Four skin influences remain
independent of owner labels. Each surviving part keeps its index ranges
when draws of one material are merged. Six sole support ports and fifteen
kinematic contact boxes are bind-space declarations; they are not optical
geometry, a vehicle controller, terrain adaptation or a damage solver.
The visor is an opaque treated exterior insert. There is no separately
accessible interior in this edition.

Near uses every original indexed triangle with the supplied vertex positions,
split normals and skin weights. Chart seams may duplicate a vertex without
changing its position. Mid and Far omit whole trim islands below 0.68 and
1.30 m span respectively, except for retained structural and recognition
features. The [worker](geometry.ts) unpacks only the needed layers. UV and
skin buffers are local to a single build.


The native Models measurements at size 1 with Eco materials below include
the rig and two procedural charts, not staging geometry or GPU driver memory.
Each level has six material draws and the same 12.172 × 8.672 × 19.180 m
bind envelope (X, Y, Z). All toes and all extremal islands survive even on
Far. No mobile FPS or terrain-contact claim is implied.

| LOD | Vertices | Triangles | Addressable surface ranges | Measured bytes |
| --- | ---: | ---: | ---: | ---: |
| Near | 79,828 | 60,997 | 572 | 8,084,690 |
| Mid | 65,569 | 51,392 | 339 | 6,999,068 |
| Far | 50,146 | 40,018 | 241 | 5,755,504 |

**Playback verification.** The Babylon 8 NullEngine comparison exercised
all six skinned material batches. At the six sampled instants, maximum
discrepancy was 2.47 μm for 78 off-axis bone probes and 2.33 μm for 96
surface samples from the two original meshes, including blended vertices.
These are measured probes, not a bound on every interpolated pose. At 41
half-second samples, the six pad pivot height ranges were 0.758–0.865 m.
The largest last-to-first pivot step was 45.6 mm. No in-between frames
were invented to conceal that original step. Scale extrema 0.32× and 2×
retained the same gait proportions and all six ankle clocks.

## Reproduce the visual comparison

In a clean checkout run the standard [Models review fixture](../../../../../tools/provider-fixtures/README.md) with a new output directory:

```sh
SCENURGY_REVIEW_WIDTH=1440 SCENURGY_REVIEW_SCOPED=1 \
  node tools/provider-fixtures/asset-review.mjs /tmp/at-te-proof \
  tools/at-te-remake/views.json
```

The fixture's ordinary capture uses the bind pose. The walking comparisons
below use the same Models player and renderer, paused using the `RigPlayer`
returned by `viewer.setModel`. For a precise replay use the supplied camera
tuples in [views.json](../../../../../tools/at-te-remake/views.json) and
apply this seek at model installation in a disposable capture checkout.
Without that seek all files show the bind pose.

```ts
const player = viewer.setModel({ ...built, stage: stageFor(built, item) }, true);
if (!player) throw Error("Missing AT-TE bone player");
const select = /^walk-(\d+)/.exec(request.file);
if (select) player.set({ clip: "walk", phase: Number(select[1]) / 1000, playing: false });
```

### Inspected captures

Babylon / Chromium, 1440 × 810. The two side views deliberately frame the
feet and body rather than the extremities. They use one fixed camera.

| Republic at 1.06 s | Republic at 3.02 s |
| --- | --- |
| ![Outer leg forward](walk-053.jpg) | ![Central leg forward](walk-151.jpg) |

![Cold weather markings from behind at 1.74 seconds](walk-087.jpg)

Compare the same pose at [Near](near.jpg), [Mid](mid.jpg) and [Far](far.jpg).
Far retains the 17 original Mid pieces that connect the upper assembly,
while small rails and ankle trim are simplified. A paired same-camera
native-render check confirmed the missing upper links are restored, and
the [Far walking frame](walk-151-far.jpg) shows that they follow the same
skeleton in motion. Near and Mid optical vertex/index, surface, skin and
paint buffers match the original adaptation byte for byte. The
[Ochre exterior close-up](cab.jpg) shows the visor and paint wear,
not a view into the vehicle.
