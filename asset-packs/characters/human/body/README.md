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
  cuff sections tilt with the bones. Each palm supports four curled fingers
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
profiles. Work and storage grow linearly with emitted geometry.

A deterministic body-only sweep used 120 clothed combinations and three
levels each. It exercised the seven tops, five bottoms, five footwear
choices (including bare feet), all three glove choices and alternating
neckwear. Forty combinations used slider endpoints. The others varied the
build and clothing ease continuously. This sample checks finiteness, weight
sums, registered part types and strictly decreasing triangle counts.
Observed maxima below include positions, normals, colours, triangle
indices, joint indices and weights. The [parent](../README.md) owns the
full model limits including head and motion data.

| Level | Triangles | Vertices |   Bytes |
| ----- | --------: | -------: | ------: |
| 0     |    18,864 |   10,920 | 803,936 |
| 1     |    10,768 |    6,840 | 498,640 |
| 2     |     4,816 |    3,199 | 221,688 |

A separate conservative comparison of the projected inner arm and outer
trunk at 91 heights flagged possible overlap on 51 of the 120 bind poses.
It ignores depth and includes compressible fabric. This probe alone cannot
establish triangle penetration or guarantee separation during motion.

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
