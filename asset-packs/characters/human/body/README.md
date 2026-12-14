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

The wardrobe selectors each admit an explicit `none`. Clothing ease
increases the space between cloth and the figure. Dyes use 24-bit sRGB.
The palette derives darker binding from the main dye.

| Selector   | Cuts                                                                            | Associated dyes                            |
| ---------- | ------------------------------------------------------------------------------- | ------------------------------------------ |
| `top`      | `tank`, `tee` (default), `longSleeve`, `jacket`, `bomber`, `dressShirt`, `suit` | `topColor`, plus `shirtColor` under a suit |
| `bottom`   | `briefs`, `shorts`, `trousers` (default), `slacks`, `jeans`                     | `bottomColor`                              |
| `shoes`    | `sneakers` (default), `highTops`, `boots`, `oxfords`                            | `shoeColor` and `trimColor`                |
| `gloves`   | `none` (default), `fingerless`, `full`                                          | `gloveColor`                               |
| `neckwear` | `none` (default), `tie`                                                         | `tieColor`                                 |

A suit top includes the visible dress shirt, collar and cuffs. Pair it
with pressed trousers of the same colour for a two-piece suit or choose
the lower garment independently. A tie is visible on both collared
shirts. Its selection and colour survive changing to a tank without
producing a phantom surface. Oxfords use the chosen shoe dye on polished
leather with a darker welt. The lace and rubber outsole stay dark.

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
  side reflects X and reverses winding. The reference fork is 825 mm
  above the floor. Shoulder, rib and hip widths control the arm's lateral
  reach independently of the selected garment. The remaining vertical
  travel follows from the segment length and its X and Z displacement.
- [Trunk](trunk.ts) interpolates transverse, anterior and posterior dimensions
  separately between pelvis, lumbar region, rib cage and neck. Broad volumes
  are combined with localized pectoral, abdominal and back contours. Fat
  contributes most to waist depth, muscle to the shoulder girdle and limbs.
  A raised trapezius blends into the throat. A cropped tank exposes
  the abdominal contours, while lined outerwear bridges them with softer
  folds. This is an artistic adult shape model with no clinical use.
- [Tailoring](tailoring.ts) works in half-turns around the trunk and
  reference stations measured upwards from the fork. Each front panel
  spans one third of a half-turn. Moving its centre edge outward while
  fixing its armhole opens a V above station 310. The inset shirt uses
  exactly those edge positions and skin weights. Curved strips on that
  chart form two notched lapels, a turned collar, welts and pocket flaps.
  Their returns descend 2 mm into the base fabric so that the profile has
  thickness. The tie reaches the belt over a dress shirt and stops at
  the jacket opening on a suit. The zip and bomber jackets instead have
  slanted pockets and a central metal tape. The lower shirt or jacket
  seam determines the end of the seat and whether a waistband is visible.
- [Arms](arms.ts) join a four-sided opening in each half-trunk. The upper
  arc sweeps over the deltoid and the lower arc enters the axilla. The
  outer profile is a quadratic B-spline. Its control points account for
  the horizontal arm pose using the actual projected arm length. The tank
  redistributes samples to shape its scoop neck and binds each armhole
  along the same seam that starts the exposed arm. The exposed limb and
  cuff sections tilt with the bones. Each section samples the outer trunk
  at its own height, including the waist and hip garment allowances. An
  extra 4–13 reference mm accounts for binding and loose fabric folds.
  Studio arms use transverse measurements, **not** the wider horizontal
  projection of the source A-pose. At 68% down the upper arm the source
  measures 95.6 / 79.6 mm (male / female); at 23% down the forearm,
  90.7 / 82.2 mm. These calibrate the neutral contours; the frame, muscle,
  fat, species and local size edits are still applied. The forearm tapers
  back to the same hand socket. The [proportions tests](../../../../tests/unit/human-proportions.test.ts)
  intersect both source cages independently of the registered relief and
  check the emitted arms, including their midpoint blend.
  At the ribs, allow 3% of the skin diameter and up to 80% of one cloth
  allowance to compress; move the section by the remaining clearance
  instead of pinching the sleeve thinner than the bare arm. Carry the
  shift up the outer deltoid rail, preserving the welded rim and both
  joint centres. The correction fades at the wrist; it does not add a
  runtime collision solve. Earlier pinned editions retain their drawing.
  On bare Studio bodies the first free strip can run almost along the
  horizontal edge of the armhole. Where the heights approach within
  0.5 reference mm, round the interior vertex outward by at most 0.8 mm
  to give an offset layer room to turn without folding the triangle.
  A short axillary sweep can also put an interior
  shoulder face through the polygonal rib edge before a garment is fitted.
  The builder tests that edge against the second strip at the requested
  detail. Only a piercing activates the medial relief: at most 10 reference
  mm or one third of the local radius, whichever is less. It fades to zero
  at the ordinary upper arm. It never moves the welded rim, discards faces
  or changes the skeleton. Existing sharp-normal splitting can now require
  fewer duplicate corners. Retained rigs and dressed charts bypass the
  correction. The [sleeve checks](../../../../tests/integration/assets/equipment-tee.test.ts)
  measure the first two strips in bind pose, not a whole-body collision guarantee.
  A short arm on a long trunk also needs room for the thumb at the hip.
  That allowance depends on the height of the wrist relative to the fork
  and preserves the same skeleton across all outfits.
  Each palm supports four curled fingers
  and an opposing thumb. Each digit has three joints. A fingerless glove
  ends at the first bending joint, 44% along the digit. The wrist and hand
  datum survive both glove cuts.
- [Legs](legs.ts) share the pelvis boundary and a curved central saddle.
  Lateral vertices follow the femur across the hip joint. Midline vertices
  carry both thigh influences to prevent a split when one leg moves.
  The offset calf and quadriceps contours, projecting patella and unequal
  ankle landmarks share a chart with the pressed trouser crease, wider
  cuffs and curved denim pocket openings.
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
toes and drop the pocket welts, buttons, zipper pull, toe caps, counters
and laces at level 2. The collar, lapels, tie and knot retain their
profiles. The ten articulated digits together use 1,200 / 660 / 280
triangles across the three levels, down from 1,900 / 1,040 / 420.
Splitting a glove at the first knuckle preserves the same triangles
with a material change at the shared ring. Work and storage grow
linearly with emitted geometry.

Three deterministic body-only sweeps each used 120 clothed combinations
at three levels (1,080 builds). The random input seeds were 6287719,
912872 and 3759420. Each sweep exercised the seven tops, five bottoms, five footwear
choices (including bare feet), all three glove choices and alternating
neckwear. Forty combinations used slider endpoints. The others varied the
build and clothing ease continuously. This sample checks finiteness, weight
sums, registered part types and strictly decreasing triangle counts.
Observed maxima below include positions, normals, colours, triangle
indices, joint indices and weights. The [parent](../README.md) owns the
full model limits including head and motion data.

| Level | Triangles | Vertices |   Bytes |
| ----- | --------: | -------: | ------: |
| 0     |    18,864 |   10,926 | 804,368 |
| 1     |    10,768 |    6,852 | 499,504 |
| 2     |     4,816 |    3,199 | 221,688 |

An independent check intersected indexed triangle edges at 91 horizontal
planes between 170 reference mm below the wrist and 90 mm above the elbow.
It compared the left arm and hand's minimum X against the torso and thigh's
maximum X, excluding narrow overlays. Before extending the sleeve allowance
past the waist, the first sweep flagged overlaps above 0.5 mm on 51 of 120
near bind poses. With the correction no sampled plane exceeded that
threshold across the three sweeps. Projection ignores depth. It cannot
establish triangle penetration or guarantee separation during motion.

Run `npm exec vitest run tests/unit/human-proportions.test.ts` for
[repeatable cross-section probes](../../../../tests/unit/human-proportions.test.ts)
through the gallery provider. These cover a loose bomber beside broad hips,
a short gloved arm level with a jacket hem, and exposed upper arm, elbow,
wrist and knee proportions. They compare exact shared positions and
influences at glove and shoe openings. Front, profile and perspective
inspection also covered walking, running, waving, squatting, clenching and
the T-pose. Extreme rotations can still crease the shoulder and underarm.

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

The same tests cast independent front rays through the two lapels, shirt
and tie, then check accessory omission and mixed cuts. Additional five-view
inspections used a narrow shoulder with shorts, suit and fingerless gloves,
a bomber with pressed trousers and full gloves, and a light blue shirt with
a burgundy tie. For a repeatable suit check, start with Rowan, set both
main dyes to `0x273a54`, and choose `suit`, `slacks`, `oxfords` and `tie`.
The side views exposed an early gap under raised trims. Adding the folded
returns closed the visible profile in all three reviewed levels. See the
[character gallery](../../README.md) for the figure comparisons.

## Optional body traits

The [species mixer](../../species/README.md) resolves each trait before
the [additional body charts](../../species/body.ts) read it. Anatomy depends
on the resolved numbers and on the exposed skin, independent of profile names.
The original body and rig still work without these charts. A continuous
colour field modulates the existing skin vertices in bind coordinates.
Mirrored, oblique bands and intersecting waves form stripes, flecks and
scale pigmentation. Explicit facial tints and cloth dyes retain their own
streams. Vertex sampling softens fine markings at distance.

The common [frame](frame.ts) applies three independent proportions before
creating garment anchors and solving the joints. At full strength,
`longNeck` lowers the neck root by 120 reference mm while keeping the chin
and inseam fixed. Its radius decreases by a tenth. The shoulder line and
the clothing follow the same affine trunk map. `longArms` adds a fifth to
both arm segments, preserving their ratio. Where the lowered elbow now
passes the hip, its lateral clearance accounts for the pelvic flare.
`broadFrame` expands the shoulder and rib span by 20%, waist by 16%,
pelvis by 12% and limb radii by 10%. Knee spacing follows the limb change.
Hand and foot sizes remain independent. Setting all three responses to
zero recovers the original landmarks.

[Closed, bowed sections](../../species/body-growth.ts) form claw tips, tufts,
scutes and fin details. Fingernails follow individual terminal phalanges,
including exposed tips under fingerless gloves. Toe claws share the toe
hinge and clear the sole. Closed gloves and shoes omit the covered claws.
Forearm and shin details use the fitted limb sections and their joint
weights. Long sleeves and trousers suppress the corresponding tufts and
scutes. A dorsal sail samples the back at the chosen garment ease. The
tail and sail roots extend inside the supporting shell. They do not cut
sewn openings or simulate cloth collisions.

The [tail sweep](../../species/body-tail.ts) appends four joints to the
pelvis chain at 9%, 31%, 54.5% and 74% travel. Radial sections start at
the dorsal meridian. The upward curl, taper and two asymmetrical fin
lobes blend separately. A missing tail omits both lobes. Anatomy below
half a slider step (0.005) has no separate surface. The [motion library](../motion.ts)
adds a travelling wave in idle, walk, run, wave and squat. The root
tracks the hips and the caudal fin follows the terminal bone. These
motions provide visual articulation without new contact or support ports.

At near, middle and far detail the tail uses 18 × 48, 12 × 32 and 8 × 20
angular and axial intervals. The dorsal web keeps its outline at all
levels, with individual rays through the middle level. A test with all
body traits at one, cropped tank, shorts, bare feet and uncovered hands
added 7,064 / 2,620 / 844 triangles over those same human body charts.
The body and rig alone occupied 1,071,780 / 577,780 / 286,908 buffer bytes
in that fixture, excluding the head. An independent run of 102 chart and
rig variants passed SDK geometry checks, including the 0.005 boundary.
An endpoint sweep across 16 dimensions (65,536 combinations) also checked
the sum of the two arm segment lengths, joint order, wrist clearance
beyond the hip and the prescribed distance from chin to neck root.
Twelve control builds (four wardrobes at three levels) matched the
pre-change human body and motion buffers. These measurements describe
local CPU output and do not establish mobile frame time.

Run `npm exec vitest run tests/unit/human-wardrobe.test.ts` and
`npm run test:unit -- species`. For visual review compare a striped,
barefoot feline in a tank and shorts with a finned aquatic figure in a
loose bomber, long trousers, boots and full gloves. Inspect front, both
profiles, back and perspective in the bind pose. The side views reveal
the caudal notch, and the rear view shows the transition at the waistband.
