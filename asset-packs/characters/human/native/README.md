# Human · Studio mesh

[Human](../README.md) · [Original Blender Studio data and CC0 attribution](../../../../tools/human-bases/README.md) · [Tests](../../../../tests/unit/human-native.test.ts)

Open **Models → Characters → Human** (`characters/human`).
Choose **Studio · male** or **Studio · female** for the two 1.76 m references.
Then try **Distance runner**, **Soft build** or **Sprinter** and the walk clip.
This is the default Human in Models. **Human · Procedural** remains explicitly
selectable for external wardrobe fitting. Species, World installation and saved
World recipes do not switch to this mesh.

## Body silhouette

[The comparison sheet](figures.jpg) is rendered from [15 fixed
recipes](figures-plan.json), not 15 baked bodies. Keep the same camera,
HD materials, lighting, wardrobe and poses when comparing a revision. The first three
columns show changes on both Studio frames. The final row checks that the
same shaping field still composes with creature controls.

- **Low fat, low muscle**: a narrower neck and shallower transition from
  the nape to the shoulder cap. No new joint offsets: the existing
  span adjustment still drives the arm. The female frame starts with a
  shallower crest and needs less vertical travel. The male chest
  loses its pronounced groove without turning into a flat board.
- **Athletic to muscular**: training lifts the shoulder cap, fills the
  chest and rounds the upper arm without thickening the waist. Arm thickness,
  Chest volume and Shoulder span still edit those features separately.
- **More fat**: the softer envelope fills the base of the neck, covers
  chest relief and favours the lower abdomen. On the male frame the
  extra width is spread through the flank into the upper thigh instead
  of tracing a second notch under the belt. Raising Muscle too keeps
  the limb volume without exposing the same relief as a lean athlete.

For in-between shapes, start from **Studio · male** or **Studio · female**.
Keep the same frame and pose. Try Body fat/Muscle pairs of 0.10/0.19 for a
slender build, 0.12/0.58 for a runner, 0.40/0.18 for a relaxed torso,
0.76/0.82 for a heavy trained build, and 0.90/0.15 for a softer build.
Edit Waist width, Hip width and Thigh volume to change where girth sits.

These are continuous art controls, not classifications or anthropometric
predictions. [Sculpt](sculpt.ts) computes weights once per recipe. The
falloffs run on each original position in millimetres, including the collar
vertices on both sides of head registration. No extra geometry, draw,
per-frame operation or second skin is involved. At the stock Body fat/Muscle
settings (0.25/0.36), the new offsets vanish.

[Shape probes](../../../../tests/unit/human-native-builds.test.ts) slice the
actual triangles, with stature normalized to the 1760 mm rest frame.
At the same shoulder span, moving Body fat/Muscle from 0.25/0.36 to
0.02/0.08 reduces the neck perimeter at y=1510 by 8.9% on the male frame
and 7.5% on the female frame. The crest drops 17 and 10 mm respectively
between x=90 and x=165, down from 39 and 26 mm. These are regression
checks on the two meshes, not targets for every body.

Run `npx vitest run tests/unit/human-native-builds.test.ts`. Render with
`SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=960 node tools/provider-fixtures/asset-review.mjs output-figures asset-packs/characters/human/native/figures-plan.json`
from repository root into a new folder. The sheet uses the central
330×540 pixels of each frame in plan order, five across.

## Edit the same head, not just its colour

The six [portrait recipes](examples.ts) combine jaw, chin, cheek, eye, lid,
nose and mouth controls. Pigment is independent. The tests also compare
their actual face positions at identical height, body blend and skin colour.

| Mira | Leon | Iris |
| --- | --- | --- |
| ![Rounded chin, full cheeks](mira.jpg) | ![Wide cheek planes, deeper jaw](leon.jpg) | ![Higher bridge, narrow jaw](iris.jpg) |
| **Pavel** | **Asha** | **Emil** |
| ![Square chin, compact eyes](pavel.jpg) | ![Projecting cheekbones](asha.jpg) | ![Wide temples, softer jaw](emil.jpg) |

## Blend humanoid profiles

The [supported controls](mix.ts) use the shared [Species resolver](../../species/parameters.ts).
Mix all 30 profiles continuously: unassigned weight stays human; totals over
one are normalized. `bodyBlend` scales the inherited frame; `paletteBlend`
scales the inherited pigments. Neither disables local face edits.
Twenty-eight trims adjust pointed ears, muzzle, brow, eye enlargement, slit
pupils, cranium, spots, tusks, frame breadth, arm length, neck length, ear fans, horns, crest, spikes, tendrils, antennae, stripes, tail length, tail fin, dorsal sail, claws, fur, scales, barbels, feline pads, reptilian bridge and upright ears.

| High elf | Ash elf | Wood elf |
| --- | --- | --- |
| ![Swept ears](high-elf.jpg) | ![Slate skin and raised ears](ash-elf.jpg) | ![Freckled cheeks](wood-elf.jpg) |
| **Orc** | **Stonekin** | **Glass grey** |
| ![Lower tusks](orc.jpg) | ![Broad frame](stonekin.jpg) | ![Enlarged eye sockets and skull](grey.jpg) |
| **Ash × orc (60:40)** | **Half-elf (50% human, manual colours)** | **Ash × orc walking** |
| ![Combined mesh](ash-orc.jpg) | ![Colour inheritance off](half-elf.jpg) | ![Walk clip, phase 0.25](hybrid-walk.jpg) |

The ear rim stretches from the original cage. Skull, sockets, lower face
and body proportions shift in the same rest frame as the fitted rig.
[Tusks](detail.ts) are extra surfaces attached to lower lip vertices 6956
and 1823, not spikes baked into the original topology. Run
`inspectNative({ ashElf: 0.6, orc: 0.4 })(6956)` to inspect the attachment
and jaw motion. The 15 frames above document the first set of face edits, before the
sclera was warmed and the iris widened slightly.

## Crown and ear studies

[Register](attachment.ts) the shared [crown sweeps](../../species/crown.ts)
on the actual head. A fixed radial probe finds a triangle and barycentric
coordinates on the reference cage. At build time those same weights locate
the attachment on the three edited vertices. This keeps the root on skin
without a second head or a per-frame search. Ear fins widen the actual
auricle; horns, eight spikes, the crest, antennae and tendrils are distinct,
selectable growths. The head carries them rigidly, without secondary sway.

| Tideborn | Nightborne | Orchid | Pearl seer |
| --- | --- | --- | --- |
| ![Profile of scalp tendrils](tideborn.jpg) | ![Angular blue portrait](nightborne.jpg) | ![Fan ears and antennae](orchid.jpg) | ![Vault and feelers](pearl.jpg) |

| Suncrest · Near | Mid | Far |
| --- | --- | --- |
| ![Horns and tendrils](suncrest.jpg) | ![Mid](suncrest-mid.jpg) | ![Far](suncrest-far.jpg) |

## Body registration and animation

The [attachment adapter](growth.ts) locates the fitted sacrum, spine,
forearms and shins on source triangles. Skin weights at each anchor are
interpolated from its corners and normalized to four influences. The
shared [Species sweeps](../../species/body.ts) then build the dorsal sail,
fringe and tail without a second torso or an extra full-body skeleton.
Only an active tail adds joints 62–65. The fin lobes require a tail.
Claws follow nail and toe groups; the four mouth feelers follow cheek
vertices 7598/2464 and lower lip vertices 6942/1809, including their
facial action offsets. Long sleeves or trousers hide the covered fringe.

| Reef walker | Back and tail root | Abyssal |
| --- | --- | --- |
| ![Articulated tail and caudal fin](reef.jpg) | ![Dorsal sail](reef-sail.jpg) | ![Facial barbels](abyssal.jpg) |
| **Kelp glider** | **Frost giant** | **Mantid** |
| ![Antennae and tendrils](kelp.jpg) | ![Coat accents and enlarged frame](frost.jpg) | ![Tall skull and compound crown](mantid.jpg) |

| Registered [profiles](specializations.ts) | Additional anatomy |
| --- | --- |
| Ironcrown, Mossling | Ten finger and ten toe claws, planted on the actual digits |
| Emberkin, Briar boar | Claws and tail, with the curl inherited from the profile |
| Reef walker, Kelp glider | Finned tail and scale plates on exposed limbs |
| Abyssal, Cobalt oracle, Mantid | Chin and cheek feelers |
| Frost giant, Nightwing | Fur tufts on exposed limbs |

Tufts and scutes are geometry plus pigment, not simulated hair or a
complete coat.

## Humanoid head variants

All [Species controls](../../species/parameters.ts) are available here,
including the three facial trims. At 0 a trim removes its trait, 0.5
inherits the mixture, and 1 gives the full response. Try separately
raising the ears (`catEars`), increasing whisker-pad volume (`feline`)
or changing the snout plane (`reptile`). These are vertex changes; they
work with `paletteBlend: 0`. The upper ears keep the original folded rim
by limiting displacement at 23 [source IDs](atlas.ts). Individual [ruff
and whisker](../head/coat.ts) roots inherit the local facial actions.

| Saurian | Basalt drake | Viper | Copperfin |
| --- | --- | --- | --- |
| ![Saurian](saurian.jpg) | ![Basalt drake](drake.jpg) | ![Viper](viper.jpg) | ![Copperfin](copperfin.jpg) |
| **Lynxkin** | **Tundra pelt** | **Dune hound** | **Snowcat** |
| ![Lynxkin](lynx.jpg) | ![Tundra pelt](tundra.jpg) | ![Dune hound](hound.jpg) | ![Snowcat](snowcat.jpg) |

These remain humanoids, not a swap to animal skulls, paws or digitigrade
skeletons. Coverage means 30 profile sliders and 28 additional trait
controls, not exact visual parity with the separate procedural Species
generator. The 53 presets have three LODs each. Tests check 1,121,480 Near
face orientations across the 53 preset cages, plus 338,560 more for
the four structured tops on both source bodies at both fit extremes.
They also exercise the tail links in Babylon with a walk pose. This detects inverted patches, not every
possible self-intersection.

## Native grooming and makeup

| Walnut | Frostline | Procession | Marsh courier |
| --- | --- | --- | --- |
| ![Boxed beard](walnut.jpg) | ![Pointed beard](frostline.jpg) | ![Festival marks](procession.jpg) | ![Left cheek only](courier.jpg) |

The [registration layer](groom.ts) reuses the same [haircut
sweeps](../head/beard.ts) and [brush stencils](../head/paint.ts) as
the standard card. Hair roots use radial probes around the neutral jaw.
Each mark is clipped against the triangles of the drawn LOD. Both systems
interpolate the original vertices' sparse facial actions; neither draws
a second human face or casts rays during animation.

Select a beard and an independent lip style, or leave the latter on Auto.
Hair colour still applies on a bald head. The two pigments in each pattern can be
retinted, shifted, scaled and limited to either cheek. Paint stays on the
skin; a large moustache, fur or a face appendage can cover it. The beard
is a swept surface, not individual simulated hairs. Extreme custom
combinations may intersect, particularly around large tusks and whiskers.

## Extremities

| Field kit | Work boots | Full gloves |
| --- | --- | --- |
| ![Field kit](field-kit.jpg) | ![Work boots](boots.jpg) | ![Full gloves](gloves.jpg) |
| **Street runner** | **Trainers** | **Fingerless gloves** |
| ![Street runner](street-runner.jpg) | ![Trainers](trainers.jpg) | ![Exposed digits](fingerless.jpg) |

[Footwear registration](wear.ts) uses each ankle's actual direction to
the toe pivot, not the old mannequin stance. Trainers, high-tops, boots
and Oxfords retain the [existing soles and uppers](../body/feet.ts).
Selecting a shoe suppresses the native foot and toe faces below the
ankle ring as well as the hidden toe claws. Bare feet still draw the
original complete mesh. Gloves are close-fitting, with an extra wrist
band. Their openings follow real phalanx loops. Full gloves hide hand
claws, not the joint animation. These are registered visual layers; no
collision cloth or arbitrary third-party outfits are implied. The low
trainer opening can show the ankle edge in close-up; the far cuffs
are simplified.

## Fitted tops and structured outerwear

| Slate | Tie and lapels | Pearl grey |
| --- | --- | --- |
| ![Slate](slate.jpg) | ![Tie and lapels](lapels.jpg) | ![Dress shirt](pearl-grey.jpg) |
| **Rider** | **Transit** | **High-tops** |
| ![Zip jacket](rider.jpg) | ![Bomber](transit.jpg) | ![High-tops](high-tops.jpg) |

Tank, T-shirt, long sleeves and dress shirt stay close to the
[registered body](fashion.ts). A [separate pattern](outerwear.ts)
measures chest, waist and seat **after** the body sliders have moved
the figure. It bridges the chest and hangs over the waistband instead
of reproducing the torso vertex for vertex. The **Clothing ease** control adds
ease without moving shoulders or changing bone lengths.

- **Slate**: longer suit coat with a shaped hem, notched lapels,
  inset shirt, optional tie, two buttons, breast welt and pocket flaps.
  [Sleeves](sleeves.ts) have their own caps, turned cuffs, shirt edges
  and small vent buttons.
- **Rider**: shorter zipped jacket with a standing collar and angled
  pockets. **Transit**: a padded blouson gathered above knit cuffs and
  a deeper waistband. Both use the same arm and body measurements.
- **Pearl grey**: a fitted dress shirt, not an extra jacket. The
  [trim patterns](../body/tailoring.ts) use the registered body for
  this cut and the outer panels for the three coats.

The new coat, cuff and collar surfaces reuse the existing skinning
palette and finish batches. The [seam tests](../../../../tests/unit/human-outerwear.test.ts)
check matching positions **and** joint weights at all three LODs.
The four refreshed outerwear images above are Chromium/Babylon HD
at 1280×720. These are skinned layers, not a dynamic cloth simulation:
a deep bend or an extreme body edit can still intersect a trim or
the trouser seat. The point query below returns the fitted lining,
not the surface of a separate coat, lapel or shoe.

### Local contour refinement

Below the neutral **Muscle** setting and as **Body fat** rises, the
rest mesh gently redistributes the deltoid cap and its lower transition,
the ribs under the arm, and the scapular ridge. Padding can also soften
the slope of the upper trapezius without shrinking the neck. The
correction is a shoulder/rib relief edit on both source frames, not a
change to whole-body breadth, joint placement, animation, fabric or
lighting. Lean trained and neutral surfaces keep their previous profile.

A lighter frame keeps its lower rib width but recesses the side below each
armpit and brings the outside of the deltoid in by a few millimetres.
A fuller frame keeps its arm volume: a small outward correction at the
deltoid transition removes its shallow notch. The trapezius correction
lowers the inner slope and lifts the outer transition a little, without
moving either the neck centre or the shoulder pivot.
Fixed-size landmark sweeps check intermediate values and their local
velocity; the two sliders still independently control body mass and tone.

## Original reference pass

These initial comparisons precede the eye, iris and upper lid refinements.

| Studio · male | Studio · female |
| --- | --- |
| ![Male, native bind pose](male.jpg) | ![Female, native bind pose](female.jpg) |
| ![Male, face and neck](male-face.jpg) | ![Female, face and neck](female-face.jpg) |

![Distance runner with Scenurgy's walk clip at phase 0.25](runner-walk.jpg)

## What changes

The comparison uses the **actual 10,582 paired positions** and all **21,160
oriented triangles** of the [packed, unsubdivided base](../base/README.md) at
Near, not section measurements, analytical replacement limbs or a second
head. The two source endpoints already share a canonical triangulation.
The first two presets deliberately set asymmetry to zero; the tests compare
the final submitted skin triangles to both original streams exactly. Hair,
eyes, brows and tongue are additional Scenurgy surfaces. There is no source
skeleton, cached Blender pose or Blender material dependency.

A source ID is independent of a material or a GPU vertex index:

1. [The atlas](atlas.ts) gathers **all** incident sculpt groups per ID. One
   dominant region is useful for inspection; ownership of a rendered face
   comes from its own group and landmarks. The 102 authored groups distinguish
   e.g. finger segments, but not the nasal bridge from the cheeks. Overlapping
   masks in the shared rest frame localize those edits. Body falloffs spread
   along real edges, not between two unrelated points which happen to touch.
2. [Sculpt](sculpt.ts) interpolates corresponding positions, then applies
   local slider deltas in millimetres. Masks are not animation weights.
   [The rig](rig.ts) registers the 61 Scenurgy joints to the source stance,
   using the actual seam loops for 30 finger pivots. It smooths and normalizes
   up to four influences once per source vertex at build time.
3. [Surface assembly](surface.ts) shares origins, weights and sparse facial
   actions at every paint/crease duplicate. [Portrait](portrait.ts) maps the
   52 expression channels onto the cage, projects brows onto the deformed
   forehead and fits eyes in the original sockets. These procedural actions
   approximate expression movement; they are not captured facial animation.

For an exact explanation of an individual point, query the source index,
**not** an offset into the combined Gallery mesh:

```ts
import { inspectNative } from "@scenurgy/characters-pack/studio-native";

const inspect = inspectNative({ femininity: 0, asymmetry: 0 });
const { vertex, position, dressed, sliders, weights, expressions } = inspect(8014);
// Nose: vertex.groups, vertex.region and overlapping vertex.zones.
// position and dressed (fitted shell) in metres; sliders = nonzero XYZ travel from min to max,
// other parameters fixed; weights = normalized bone contributions.
// inspect(7956) is on the left eye rim and has an eyeBlinkLeft offset.
```

This optional authoring query computes bindings once. It does not run on
animation frames. A slider changing pigment or an accessory does not appear
as a geometric displacement of the underlying point.

## Scope and tradeoffs

- The [card](gallery.ts) exposes 143 fields including LOD. It retains the
  [body proportions](../body/parameters.ts), stature, muscle and fat, source
  blend, skin, hair and headwear, plus the [face controls](../head/parameters.ts).
  Eye size, spacing, tilt, lid opening/fold, jaw, chin, cheeks, nose width,
  length, tip and bridge, mouth size/position and lip volume move the source
  itself. Iris size and brow thickness affect the fitted inserts.
- The native card retains the standard Human field keys with **clothed**
  top/bottom choices. It does **not** install the production equipment-layer
  compositor. Use Human · Procedural or Species for third-party wearables.
  The neckline is simplified. Buzz cuts and bobs may
  cross the scalp or ears, especially with extreme skull and ear shapes.
- Chromium/Babylon HD, 720×405. The second visual pass replaced a stepped
  collar with the actual collar loop and a hard lip paint cut with a feathered
  pigment mask. Hair edges and exposed eye whites remain stylized. Mid/Far
  simplify the shirt edge; use Near for portraits. Counts below are for the
  same male preset, including inserts and hair. Bytes are measured model
  buffers, not JS heap, GPU allocation, download size or mobile performance.

| LOD | Native triangles | Drawn triangles | Drawn vertices | Bytes | Geometry draws |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Near](male.jpg) | 21,160 | 29,134 | 16,055 | 1,809,760 | 10 |
| [Mid](mid.jpg) | 12,600 | 15,375 | 8,243 | 963,598 | 10 |
| [Far](far.jpg) | 5,300 | 6,260 | 3,370 | 427,412 | 10 |

Mid/Far use [precomputed edge collapses](../../../../tools/human-bases/retire.py)
with a surviving source ID at each corner. The test checks all oriented
edges, all preset/LOD builds, facial channel presence and actual Babylon
skin deformation at a walk pose, including duplicate vertices at seams.
Use `npx vitest run tests/unit/human-native.test.ts tests/unit/human-outerwear.test.ts` from repository root.
