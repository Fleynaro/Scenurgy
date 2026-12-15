# AT-AT · Imperial walker

![Polar column, native Models deck](near.jpg)

[Ground vehicles](../README.md) · [Models](index.ts) · [Motion](../../../../animations/animals/mechanical.ts) · [Survey](../../../../../tools/at-at-remake/README.md) · [Tests](../../../../../tests/unit/at-at.test.ts)

**Artwork:** [ATAT Elite (free)](https://sketchfab.com/3d-models/atat-elite-free-c662ecfeb21a4ad4b2bda173877db1f2)
by Don Flexxeo (Viralis), adapted, [CC BY-NC-SA 4.0](LICENSE.mesh.md).
Separate non-commercial artwork licence; see that file for modifications.
No model textures, UVs, source GLB or photographic pixels are distributed.

## Inspect and animate

Open Models → Star Wars → Vehicles → **AT-AT · Imperial walker**. The first
preset is the cool-grey reference. The **Section** slider at 1 removes the visible half of the
head shell for access to the bridge; 2 additionally exposes both decks.
Use the **Interior section** preset for the latter. The articulated cockpit
has two forward seats, separate consoles, footrests, an observer and a rear
hatch. Two passenger levels have adjustable paired benches, illuminated
aisles and a connecting ladder. These are newly authored **visual**
interiors, not scanned surfaces, walkable level volumes or usable seats.
Far restores closed covers and omits the rooms.

In Animate select **Walk**, **Watch**, or **Start, walk and stop**. The
[20-joint palette](rig.ts) has a common root, torso, collar and head plus
four independent Hip → Knee → Ankle → Foot chains. All rigid surfaces carry
one nonzero bone influence. No native skeleton existed in the source model.
The cockpit turns with the head. Rebuilding any distance keeps joint and
clip IDs. Motion programs use only the joint schema, not this builder's ID.

The [four-beat solver](../../../../animations/animals/mechanical.ts) drives
an in-place belt, one recovery leg at a time. At nominal speed the body would
travel height × stride each cycle. Use a root track to travel in an authored
scene. The score editor accepts layered poses, head gestures and gait keys;
native clips use the selected stride, cycle duration and pad lift. Stride
errors outside reachable actuator travel are reported as diagnostics.
This is a rig for animation, not path planning, terrain following, a dynamic
contact solver, damage simulation or a space-flight vehicle.

## Geometry and material budgets

Source shells use 39,602 / 30,858 / 23,246 triangles at Near / Mid / Far,
respectively, across 233 / 63 / 35 semantically distinct ranges. Mid omits
small fasteners. Far drops additional trim and housings, retaining the aft rib, all four axles and every
hinged link. Eco device geometry caps Near at Mid. The 22.5 m reference
height, width, length and leg proportions are independent of the coating
tier. Rebuild only the requested representation and reuse read-only,
compressed stock; never reuse transferred arrays.

[Coatings](paint.ts) author a periodic procedural chart for paint seams,
drips and chipped finish and a separate sole abrasion field. Eco, Standard,
HD and Ultra select 128, 256, 512 and 1,024 square samples; the reference
photos guide the palette, not the pixels. Geometry LOD never changes the
swatch. Screen strips and the narrow red slit are emissive, without baked
halos. Kinematic local proxies and support ports use the reference pose.
## Reproduction and limits

Use `/models.html?model=star-wars%2Fat-at` or run
`npx vitest run tests/unit/at-at.test.ts`. The [numeric controls](parameters.ts)
give min / max / step / initial in that order. Coating colours are packed
sRGB; all other finish amounts are unit fractions except emission. Height is
in metres. Leg proportion redistributes height about the hip plane without
changing eye-to-ground scale globally. X is left, Y is up and Z is forward.
The two rows of each deck have 2–6 benches each. The polar, factory, salt
and slate finishes, like the interior section, are parameter examples; the
same geometry and motion code runs for all five.

Each build checks palette and skin against the SDK. LOD changes preserve
the dimensions of the neutral shell and every support port. The exposed
section at Near/Mid clips across X=0 and removes adjacent covers on the
viewer-facing side. At Far the intentional switch back to a closed,
unoccupied hull is not a continuous cut. Open-section cameras therefore
belong at Near. The gallery mesh batches by finish, not by triangle group;
the semantic index ranges still map a pick to its original component.

### Contact and physical scope

The handoff from stance to recovery is at 76% of each cycle; with four
equal phase offsets that leaves at least three planted pads in the stock
gaits. The attachment chain lives below the common root, not below
the rocking armour, so deck roll cannot move the pivots after the solve.
Each pose integrates cadence and travel independently. The solver
computes the next contact from the middle of the next support interval.
A custom score can combine a body-sized translation and a head scan with
this gait without deforming the armour itself. Ground ports and kinematic
proxies describe the **bind pose**; they do not participate in motion IK.
There is no locomotion AI or support solver over an uneven world surface.

To audit visual picks, `describeAtAt()` returns the source range names,
the stable owner of each range and its last supported tier. Construction
adds cabin and deck fittings. Each solid range belongs to a single joint,
not an interpolation between joints. The shell is treated as a parked
assembly in physics; chips on its paintwork are procedural weathering,
not a live fracture capability.

### Native review frames

![Two pilot seats, observer and console banks](bridge.jpg)

![Two passenger decks with an aft ladder opening](deck.jpg)

The screenshots in this folder are actual Chromium/Babylon images. Use
[the review tool](../../../../../tools/provider-fixtures/asset-review.mjs)
with a fresh directory and the [camera plan](frames.json) to reproduce them.
Standard Models inspection deck, 1536 × 864, HD coating, Ultra geometry,
Near. The close camera is on the exposed (+X) side. The cut is for inspection;
none of the production renders replace geometry with a 2D plate.

Measured on the unmodified Polar column preset at Standard coating:

| Distance | Triangles including fittings | Measured bytes | Semantic ranges |
| --- | ---: | ---: | ---: |
| Near | 52,514 | 6,612,692 | 417 |
| Mid | 37,914 | 5,011,140 | 217 |
| Far | 23,246 | 3,122,204 | 35 |

All three extents agree at 11.432 × 22.500 × 27.486 m. The seven focused
tests cover ownership, material transfer and sections, independent FK on
three sets of proportions and 33 actual Babylon skeleton samples. No real
device frame-time or gameplay collision measurements were taken.
