# Parametric human head

[Human provider](../README.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Visual and geometry checks](../../../../docs/TESTING_PLAN.md)

The [control schema](parameters.ts) defines the skull, facial features, colours
and grooming choices of the human provider. This directory owns the local
sculpt and its facial deltas. Character placement, body proportions, bones,
material batching, validation and animation playback belong to the caller.
These modules do not read the World or the browser.

The human decoder supplies every missing value from `headDefaults`. The
normalized sliders have an inclusive 0–1 range and a 0.01 editor step.
A midpoint generally denotes the reference sculpt. `maturity` controls soft
tissue relief in the adult form. It does not determine chronological age.
The same fields apply to any body shape. Hair and beard choices are
independent. The iris, hair, brows and lip tint use packed 24-bit sRGB.
The lip finish interpolates 58% of the way from the skin swatch to its tint.

The design invariant is shared landmarks. Changing jaw proportions, eye spacing
or the selected detail must carry lids, lip contours and their displacement
fields with the generated shape. A held-out combination pairs a narrow face,
broad jaw, widely spaced eyes, ponytail and goatee. Bald with no beard should
remove both sets of visible fibres while retaining brows and lashes. These
are tests of one local construction, independent of presets or scene labels.

## Sculpt and articulation

[The head entry](index.ts) attaches a lazy geometry recipe under the neck.
Its coordinate convention is right-handed, +Y up and +Z forward. Positive X
is the character's left. The [shared frame](frame.ts) measures landmark
offsets from the chin on a nominal 230 mm adult sculpt and rescales into
the human's actual head height. Its reference is the supplied adult neutral
portrait, profile and three-quarter studies. All control stations and
regional colour multipliers are original artistic choices, without measured
anatomical or diagnostic claims.

1. [The shell](shell.ts) interpolates sagittal stations using nonuniform
   cubic Hermite tangents. Front half-ellipses receive analytical orbital,
   cheek, nasal and jaw relief. The signed horizontal chart reaches −70 and
   +70 at the temples. It scales with the local skull radius.
2. The mouth rectangle spans chart coordinates ±32 and elevations 24–60.
   Each eye spans magnitudes 12–52 and heights 90–130. The shell omits
   those faces. Matched polar contours join each boundary to the mobile
   [lip or lid strip](apertures.ts). Equal positions weld within a material
   for smooth normals. Matching seam positions and deformation weights
   preserve continuity where the material changes.
3. [Eyes](eyes.ts) use an exposed parabolic cap, a pigmented radial iris,
   pupil, lash margins, upper and lower lids and brows. [The mouth](mouth.ts)
   has a recessed backing, two dental arches and a tongue. [The ears and
   nostrils](features.ts) complete the lateral silhouette and nose recesses.
   Nostrils are dark surface insets. The eye and oral interior are visual
   approximations. No chewing simulation or inner airway is represented.
4. [Expression fields](expression.ts) emit local sparse offsets on the
   existing head joint. The 52 channel names follow ARKit anatomical side
   conventions. Eyelids converge on a common arc. Gaze features follow the
   eye surface. The jaw rotates 0.226 radians around a transverse hinge.
   A product term between jawOpen and mouthClose cancels lip separation
   with the jaw lowered. Sparse travels below 0.01 sculpt millimetres are
   discarded. Extreme simultaneous opposing commands can intersect.
5. The head shares the body's skin paint. Eye, eyebrow, lash, upper and
   lower lip, oral recess, tongue and enamel slots remain separately
   pickable through the provider's material batching. All are opaque.
   There is no head-owned collider, fracture or attachment port.

The parameter domains and availability are authoritative in [the schema](parameters.ts).
Changing faceWidth or faceDepth scales the chart breadth or depth by
0.91–1.09 or 0.90–1.10. jawWidth, chinWidth, chinLength and chinProjection
affect lower contours independently. cheekbones and cheeks modulate the
malar pad and soft tissue. earSize and earAngle scale and flare the ear cup.
eyeSize, eyeSpacing, eyeTilt, eyeOpening and irisSize adjust the aperture,
orbital centre, canthus line, arc height and iris radius. browHeight and
browThickness set the matching arch. The independent `browSpan` slider
extends each brow along the skin from 34 to 50 sculpt mm without moving
the eyes. Neutral 0.5 gives the original 42 mm and needs no additional
wire key for a Human or Species recipe. noseWidth, noseLength, noseBridge and
noseTip alter the alar width, apex elevation and bridge and tip prominence.
mouthWidth, mouthHeight and lipVolume alter the lip span, elevation and
vermilion thickness. All shape adjustments are relative to the selected
head height.

## Shared nonhuman landmarks

The optional [trait chart](../../species/traits.ts) supplies unit responses to
the same head frame. No species name enters the sculpt. The absent chart
preserves the human vertex streams. The supplied fantasy portrait line-up,
reptilian profiles and science-fiction silhouettes informed the contrast
between swept ears, upright ears, fin rays, projecting jaws and high vaults.
All dimensions below are artistic choices in the same 230 mm frame.

- `muzzle` moves the incisors and lips forward up to 56 mm. A fourth-power
  bell tapers the snout towards the cheeks. The recessed oral backing,
  dental rows and tongue sample the projection at the seam. `feline` and
  `reptile` jointly flatten the bridge, then contribute paired whisker
  pads and lateral nasal ridges independently. `brow` adds a sloping
  supraorbital ridge and broadens the jaw angle. `cranium` stretches the
  vault by up to 40 mm and sweeps it back 18 mm. The final point transform
  also carries the scalp, fitted hat and cranial attachments.
- `largeEyes` expands each orbital opening inside the original 40 mm patch.
  Its wet margins meet on the cap's horizontal chart even where the skull
  narrows above the lids. `slit` squeezes the inner iris and pupil along
  one axis while elongating them along the other. A subdivided pupil avoids
  chords cutting through the cap. Both surfaces retain the gaze channels.
- `pointedEars`, `catEars` and `finEars` deform one pair of ear cups.
  When the sum exceeds one, normalize those three influences together.
  Otherwise the remainder keeps the adult helix. Fin webs use 48/32/16
  angular intervals, preserving the tips at every detail. A hat or loose
  hair can obscure a raised ear. Hair, hats and ears have no collision solver.

For a recombination probe, use a narrow face with a broad jaw, half feline
and half fin ears, fully enlarged slit eyes and cheek paint. Close one eye,
open the jaw a third and smile. Inspect both temples and the opposite pupil.
With all ear responses removed only the original two adult ears should
remain. The same head, ear, nose and ocular slot IDs serve all variants.
The [character provider](../../README.md) owns full-body budgets and checks.

### Natural markings and surface detail

[Markings](markings.ts) clip convex leaves, flecks and the nose pad to
the active skin triangulation. Pigmented tissue uses `marking` or
`secondary` with a stable range per occurrence. These marks follow the
same expression weights as cosmetics. Their area is proportional to the
response because their radii scale with its square root. Offsets along
+Z are 0.36 mm for bands, 0.4 mm for the nose pad and 0.62 mm for spots.
Cosmetic paint moves out to 0.9 mm on a marked face so it covers them.
Shallow oblique views can still alias on the edges.

[Coat geometry](coat.ts) attaches tapered tufts and fine whisker ribbons
to the cheek and muzzle. Shafts follow the expression at their root.
Raised scutes sample the skin and muscle chart point by point. These
features use the same `FurTuft` and `Scute` types as the limbs, plus
`whisker` for tactile hairs. Slender whiskers, small spots and individual
plates disappear by far detail. The principal stripes, larger spots,
three tufts per side and the broad scale tint remain. No separate detail
surface is declared for a response below half an editor tick (0.005).
Fur and scales can coexist. Motion has no hair dynamics.

An isolated component check with all responses at one, bald scalp and
striped cosmetics measured 23,439 / 8,837 / 2,801 head triangles.
The 100-sample deterministic sweep covered all 52 channels, finite
coordinates and offsets, triangle winding relative to normals, complete
index range partitions and decreasing triangle counts. Isolated Babylon
views of the lynx, saurian and a mixed feline and finned face included a
one-sided blink, smile and partially open mouth from four orthographic
sides and perspective at every level. These checks do not measure mobile
performance or arbitrary combinations of simultaneous expressions.

## Checks and limitations

The shell, orbital sectors, dental arches and ear cups each reduce sample
counts across three representations. The far recipe also omits the lower
lash strips and corneal glints. The first release measured 15,102 / 6,108 /
2,048 triangles for the ungroomed head. Work is linear in emitted
samples for a fixed channel set. Each build owns its frame, a cache of up
to 256 sections and the requested detail's buffers. Unrecognized recipe
fields fail validation in the parent provider.

Run `npm run typecheck` and `npm exec eslint asset-packs/characters/human/head`
from the repository root. For a visual probe, set a bare scalp, faceWidth
0.1, jawWidth 0.88 and eyeSpacing 0.9. Compare the four orthographic sides
and perspective at each level. Scrub left and right blinks separately and
together, then try a smile at half jaw opening. Initial isolated Babylon
checks covered those views, blink and smile. They do not certify combined
poses, optical recognition or mobile timing.

## Scalp and facial hair

[Hair geometry](hair.ts) shares the skull's surface function and the head joint.
A bald choice emits no scalp hair. Other choices start at a periodic curve
with a central peak, recessed temples, ear clearance and a lower nape.
`buzz` uses this layer alone. `crop`, `swept` and `curly` add tightly
sampled raised locks. `receding` retains the comb, part, length and volume
controls of `swept` but exposes more forehead. The hairline rises about
6 mm at the centre and 18 mm at the temples in the 230 mm head frame.
Moving the part exposes more of one temple and covers the opposite one.
The roots blend back to the usual sideburns while the nape stays put.
This changes the existing cap and locks, not the skull, rig or draw count.
`bun` and `ponytail` add a separately addressed knot
or hanging taper behind the head. `long` and `bob` use two continuous
surfaces running from the part to the tips with inner returns and separate
temple locks. The far level omits raised scalp ribbons. The two sides, knot
or tail and main scalp retain their semantic identities. Variable strand
shading comes from analytic periodic functions. Regeneration consumes no
global random state.

hairLength extends the free ends or changes loft on a close cut. hairVolume
sets the fullness of each style except the buzz cut. hairWave controls the
lateral oscillation of the strands. hairPart shifts a loose part or sweep.
Inactive options stay in the recipe for the next style. Hair is opaque
sculpted geometry. Long ends follow the head rigidly and can intersect
clothing or shoulders in motion. No strand dynamics or transparency model
is implied.

[Facial hair](beard.ts) shares the upper lip and jaw deformation masks.
`none` clears the jaw. Its automatic pairing leaves the lip bare. A moustache occupies the upper lip only.
`goatee` narrows the jaw layer, `full` extends toward the sideburns and
`stubble` uses lower relief and a swatch blended with skin. beardLength
controls growth on the longer styles. Scalp hair and longer facial hair
use the same dye. All three slots use the keratin substrate.

A held-out narrow adult with a broad jaw, wide-set eyes, ponytail and goatee
keeps the knot and moustache at every level. An independent long-haired
adult with a shifted part keeps both curtain surfaces. Both were inspected
in the Babylon viewer from four sides and perspective at each level. Pure
head builds for 100 deterministic shape samples checked all 52 active
channels, finite positions and offsets, triangle winding, surface coverage
and lower geometry cost across the sampled levels. This is component
evidence. Production-level checks and material budgets are owned by the
[human provider](../README.md).

## Fitted headwear

[Headwear](headwear.ts) shares a 156 + 7 cos(a) mm seat above the chin,
with azimuth a measured from the forehead. The hair cap ends inside that
opening. Long curtains descend from the cuff and tied styles move to the
nape. The independent `headwear` selector offers none, cap, beanie, fedora
and bucket. Set the two packed sRGB8 dyes `headwearColor` and `bandColor`.
A normalized `brimWidth` changes the projection on all cuts except the beanie.
The crown, band and optional brim remain separate optical occurrences in
two fabric batches. The cap button drops at far detail. See the
[geometry checks](../../../../tests/unit/human-grooming.test.ts). The four
cuts were inspected in four orthographic views and perspective at all
three detail levels in Babylon.

## Portrait and grooming changes in 1.1

The four supplied adult studios and full-length references guided the
anatomical landmarks. No photograph is projected onto the mesh.
The new profile narrows the lower third continuously. The nose tip,
corners of the mouth and cheek fullness respond to `asymmetry`.
The iris has a dark outer ring, a warm inner collar and upper lid shade.
Near lashes use 24 tapered triangles per upper lid and inherit the blink
motion at the wet line. The lid fold and outer brow arch have independent
sliders. The `complexion` slider changes regional vascular tint and
`skinDetail` changes close-up grain only. See [locality checks](../../../../tests/unit/human-face.test.ts).

The additional cuts are fade, undercut, quiff, fringe, waves and braid.
[Lock guides](locks.ts) add wisps near the temples and three individually
addressed strands under `hair.gather`. Their transverse motion is sin(a)
while depth follows sin(2a), with phases separated by one third of a turn.
Headwear suppresses the exposed fringe. The near finish interpolates the
grid coordinates across and along locks to orient fine fibres. Mid and far
receive no fibre UVs. See [provider material checks](../../../../tests/unit/human-materials.test.ts).

The jaw also offers boxed, chinstrap and pointed shapes. With `moustache`
set to `auto`, stubble includes short lip hair, a bare jaw and chinstrap
leave the lip clear, and longer paired styles use a chevron. The old beard
choice `moustache` remains available. Choose `none` to clear just the upper
lip. Explicit pencil, chevron, walrus, handlebar and horseshoe choices
override the pairing. The beard and moustache retain separate optical
ranges even when the same hair dye and PBR draw serve both. The shared
length control changes their reach. No joint or expression is added.

## Face paint

The [pattern controls](paint-options.ts) select stripes, chevrons, a star
constellation, festival rays, lightning or diamonds. Apply either side in
anatomical coordinates or mirror both. Each side gets a hierarchy node
such as `paint.left`. Its visible strokes have separate hit ranges even
when both pigments share a colour. The default `none` allocates no coating.
Stubble uses isotropic grain because the short hairs have no comb direction.

[Projection](paint.ts) clips the stencil against the existing cheek and
forehead triangles at the requested detail level. Each new point uses the
same barycentric weights for the bind position and the sparse facial
deltas. A 0.12 mm forward offset reduces depth fighting. These opaque marks
follow facial motion and remain beneath overhanging hair. At distance a thin
mark can alias. See the [cheek hit and motion checks](../../../../tests/integration/assets/human.test.ts).
