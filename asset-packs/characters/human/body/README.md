# Body and wardrobe

[Human builder](../README.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Open performance and animation risk](../../../../docs/PROJECT_ISSUES.md#p02)

[Parameters](parameters.ts) supplies the human provider's editable proportions,
garment cuts, packed sRGB colours and semantic vocabulary. The parent owns
validation, recipe identity, material registration and assembly. These helpers
are pure pack code. They do not register another provider or write World state.

Each scalar is a continuous fraction from 0 to 1. The midpoint of a body control
selects a reference proportion at the current stature and build. Changing leg
length reallocates stature between trunk and legs. Shoulder span, chest volume,
waist and hip width can vary independently. Arm length and thickness, hand size,
thigh and calf volume and foot size act locally. The parent supplies height in
metres and separate frame, muscle and fat blends.

The top, bottom and footwear selectors each admit an explicit `none`. Available
cuts include a cropped tank, tee, sweatshirt, zip jacket, briefs, shorts,
trousers, trainers, high-tops, boots and cap-toe Oxfords. Clothing ease increases the space between cloth
and the figure. Dyes, laces and sole colours use 24-bit sRGB. The palette derives
darker edge binding from the main dye, so a colour change keeps matching trim.
The Oxford uses the chosen shoe dye on polished leather with a darker welt.
Its lace and rubber outsole stay dark. Other shoes take `trimColor`.

The design invariant is one set of landmarks shared by the skeleton and
surface construction at all three levels. A short-legged figure with a broad
waist, high muscle and fat, shorts, long sleeves and bare feet exercises
independent choices. Unsupported cuts must fail recipe validation. Cloth
simulation, anatomical simulation and independent runtime wardrobe objects
are outside this geometry helper's scope. See the parent for integration
status and checks.

## Construction

[body](index.ts) accepts a new [draft](../mesh.ts) and a decoded human. It
declares the parent-first rig, semantic parts and deferred surface callbacks.
The caller requests a single detail level from the draft. There are no jobs,
renderer objects, time-dependent choices or persistent caches inside this
module. The optional surfaces are omitted at construction, so there is no
second skin hiding inside a garment.

- [Frame](frame.ts) uses authored millimetre stations on a 1760 mm adult.
  The final scale factor is stature in metres divided by 1760. The feet
  remain on Y = 0, X points to anatomical left and Z points forward. Shoulder,
  elbow and wrist pivots form a low A-pose. Every occurrence on the opposite
  side reflects X and reverses winding.
- [Trunk](trunk.ts) interpolates transverse, anterior and posterior dimensions
  separately between pelvis, lumbar region, rib cage and neck. Broad volumes
  are combined with localized pectoral, abdominal and back contours. Fat
  contributes most to waist depth, muscle to the shoulder girdle and limbs.
  This is an artistic adult shape model, with no clinical interpretation.
- [Arms](arms.ts) join a four-sided opening in each half-trunk. The upper
  arc sweeps over the deltoid and the lower arc enters the axilla. The
  outer profile is a quadratic B-spline. Its control points account for
  the horizontal arm pose using the actual projected arm length. The tank
  redistributes samples to shape its scoop neck and binds each armhole
  along the same seam that starts the exposed arm. Each palm supports four curled fingers and an opposing thumb. Each digit owns
  a surface and three joints, with smooth transitions across knuckles.
- [Legs](legs.ts) share the pelvis boundary and a curved central saddle.
  Lateral vertices follow the femur across the hip joint. Midline vertices
  carry both thigh influences to prevent a split when one leg moves.
- [Feet](feet.ts) continue the last shin ring onto the instep or the shoe
  shaft. Bare feet have five named toes per side. A common ball pivot
  deforms the forefoot. Outsoles have hard lower edges, and the six exposed
  lace crossings on each low shoe follow the curved upper. Boots and
  high-tops add a padded shaft with two more crossings. The boot and
  Oxford have separately pickable toe caps and heel counters. A narrower
  Oxford last lengthens the toe by 19 reference millimetres and raises
  the underside between the heel and ball by up to 9 mm. The underside has
  a vertex directly beneath each ankle on the support plane even for a
  bare foot with a raised medial arch.

The `body` and `torso` group nodes survive clothing changes. Visible torso,
sleeves, cuffs, upper and lower limbs, waistband, pockets, zipper, pull and
foot surfaces have individual slot owners. A covered area yields the
garment's slot. The hand, foot and neck references survive at all levels.
Changing cuts rebuilds the asset. Independent undressing during playback,
free skirts, simulated fabric folds and guaranteed collision-free contacts
during arbitrary joint rotations are unsupported. Digits enter the palm
and forefoot through overlapping roots. The mesh is intended for rendering,
not watertight solid modelling.

## Detail and verification

The trunk has six circumferential panels. Arms and legs each use four.
Every panel has 8, 6 or 4 edges at levels 0, 1 or 2 respectively. The exact
boundary sampling and joint assignments agree across adjoining sections.
The lower levels also thin the station sequences, simplify the fingers and
toes and drop the pocket welts, zipper pull, toe caps, counters and laces at level 2. Work and
storage grow linearly with emitted vertices and triangles.

The original wardrobe baseline used an isolated body sweep of 120 deterministic dimension combinations including
all 60 original clothing combinations at each level. It checked finite positions, unit
weight sums, known part types and a minimum height of exactly zero. Maximum
observed costs for the body alone were as follows. Byte counts include
position, normal, triangle, joint and weight arrays. The head, rig clips
and metadata are additional. See the [parent](../README.md) for whole-model
budgets and integration evidence.

| Level | Triangles |   Bytes |
| ----- | --------: | ------: |
| 0     |    17,668 | 638,848 |
| 1     |     9,904 | 366,136 |
| 2     |     4,604 | 179,760 |

An independent check intersected vertical rays below both ankle joints
with the emitted foot triangles. All 720 contacts reached the support
plane, including bare feet. A separate edge-pair check displaced each
vertex according to its actual skin weights and compared the projected
endpoints at a tolerance of 0.1 micrometres. No unmatched edges remained
on the main shell. The check excluded the neck opening, separate digit
roots and narrow overlays such as pockets, the zipper and laces.

Reproduce the [parameter checks](../../../../tests/unit/human-parameters.test.ts)
from the repository root with `npm exec vitest run tests/unit/human-parameters.test.ts`.
In the gallery, compare the front, back, both sides and perspective at each
level. The squat tests hip blending, T-pose tests the shoulder seams and
the hand-clench cycle tests the smallest articulated components. These
desktop checks do not establish mobile performance or solve the full P02 risk.

The [wardrobe tests](../../../../tests/unit/human-wardrobe.test.ts) use
the public gallery provider. Run
`npm exec vitest run tests/unit/human-wardrobe.test.ts`. They compare
the actual indexed outsole extent and contacts on a 1.53 m adult with
short legs and maximum foot size. A five-view Babylon inspection of
Rowan in Oxfords and Mira in shorts and high-tops at all three levels
confirmed the longer dress toe, the different shaft heights and the
absence of a visible gap between the shin and the shoe. Compare front,
both sides, back and perspective with studio light and the bind pose.
