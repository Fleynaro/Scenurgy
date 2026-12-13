# A supported descent under a retained walking shelf

[Site construction](../README.md) • [Optional installation](../../../specialists/site/descent.ts) • [Scalar boundary](../../../../nature/volumetric/README.md#a-continuous-void-boundary)

One **optional** installed construction service can meet a
`fold:LowerGallery` request in a dry Site survey. The grant is for a
supported walk through a real exterior opening, down around a rock mass
and under the upper walking path. It is not a cellar connector, a
constructed dungeon or permission to excavate an existing World.

## Grant and deterministic route

`descentSitePack({ fallMm: 4050, gradePermille: 225, bank: "either" })`
is installed by the host, its worker and the cold reader. Specify the
interior shelf separation (3,900–5,100 mm), the largest design fall per
metre on the four **interior** ramps (160–245 mm) and the local bank
(`west`, `east`, `either`). A walking pitch is not a number of grid
stations. All three settings enter the exact installation pin, even
where the same footprint fits two different grades. Neither the old
`hollow` nor `karst` grant implies a folded route, and ordinary restored
programs gain no new default or menu item.

The [route fitter](route.ts) enumerates lateral and return runs on a
1.5 m lattice. Reject an assignment unless its four retained level turns
leave sufficient inclined length. Prefer the shortest excavation, then
the smaller maximum reach, then the smaller footprint. Only two equally
valid banks can consult the owner subseed. Selection does not read an
example ID, a World title, a station witness or any verifier result.
There is one complete turn in this edition. It needs at least five by
seven odd survey stations, increased to cover the solved metric envelope
plus the untouched exterior half cells, and a separate free approach.

## From solid rock to one aperture

The [writer](make.ts) requests the common [excavated rim](../cavern.ts)
without its end wall. The same upper shelf arrives at −4.25 m in the local
+Y-up frame. The two axial joins are the extracted mouth end at Z = −1.5 m
and the implicit field boundary at Z = −3 m. Neither is a second shell
or a door. The [zipper](join.ts) walks the actual cut edges, with no
replacement ring sampled from an analytic ellipse. The LOD controls the
contour count on either side, never the level height or ground lease.

[Rock density](field.ts) takes the minimum of finite, warped, elliptical
voids with rounded ends. A local floor half-space intersects each void.
The inner walking core continues **below** each design floor before clipping,
so the lower lattice endpoint of a floor crossing cannot be displaced by
a side wall. Independently intersect the union with solid supporting rock
immediately under each ramp: a wide neighbouring wall near a bend could
otherwise undercut that ramp. The guard ends above a genuine lower
chamber. Its presence never grants headroom; measure the actual result.

One request evaluates only one lattice. Far, active near and isolated
inspection respectively use 0.75 / 0.5 / 0.375 m spacing in XZ and
0.875 / 0.75 / 0.625 m in Y. The XZ grade breaks are shared. The
caps of 8,192 / 16,384 / 32,768 triangles apply to the scalar section;
the whole-owner reader cuts off at 35,000. The contour helper classifies
exhaustion separately; a partial mesh is never published as a shorter
walk. Bounds and nominal slope alone do not confer permission. A trusted
Site verifier that refuses this offer does not prove a different grade,
placement or provider impossible.

The [readback](check.ts) sees ownership, a physical grant and geometry,
not a seed or guessed bank. It pairs signed, opposite edges, enforces
the unmodified perimeter and measures both candidate sides. It must find
one continuous descent, real material and surface roles on both layers,
an intervening slab of at least 0.45 m, and overhead rock on the interior
probes. At the shared XZ, relying on either the topmost height or the
first vertically found support would incorrectly fuse the shelves. A
column index limits candidates while retaining all layers. Every walking
leg also clips the nearby triangles against the upright body, not just
their vertices or a sampled height texture. A second [continuous floor
check](ribbon.ts) clips all nearby upward facets to the full projected
support strip. It requires continuous area coverage and at most 8 mm
residual against the design plane over each clipped polygon. A hole
between two sampled poses must not get a route by hiding between rays.

The sampler evaluates four finite reaches per lattice point. For C cells
and F emitted triangles, extraction takes O(C + F) work and storage,
including the one-sample normal halo. The reader accepts at most 262,144
triangle-to-column references in 1.5 m bins, plus two linear triangle
sweeps per leg of a fixed sixteen-leg walk. The nine layer-separation
probes measure a minimum across the crossing, not a rock-strength model
or an exhaustive proof over every other part of the volume. Use the
measured footprint, not the scalar grid, as the optical and solid source.

There are two opaque Site materials. Earth owns the mantle, approach and
wearing strips. Stone owns the arch, vaults, side walls and terminal wall.
In addition to the retained outer slots, the two join ranges use
`lip:floor` and `lip:vault`. `descent:0:` through `descent:3:` indicate the
closest three-dimensional run, followed by `wall`, `floor`, `vault` or
`endwall`. The last wall is a closed blind end. Classification follows
actual oriented triangles, not a proximity sphere in the renderer.
Per-corner rock tint follows metre-space bedding. Transform smooth field
normals by the same rotation as the position but without translation.
Neither the inspection level nor any tint adds a physics shape.
No ladders, branch graph in this provider, subterranean water, dynamic
soil, fracture or destructible support are implied.

## Reproduce and interpret the controls

Run `npm exec -- vitest run tests/integration/settlement/descent-geometry.test.ts tests/integration/settlement/descent.test.ts --maxWorkers=1 --minWorkers=1`.
The [geometry matrix](../../../../../tests/integration/settlement/descent-geometry.test.ts)
uses 3 m and 4 m pitches with independent survey seeds 95485182,
1015996319 and 3400957021. The first design separates its levels by
4.05 m at a maximum design grade of 225 mm/m with either bank allowed,
the second by 4.90 m at 195 mm/m on the west bank.

The original diagnostic found a disappearing sole at the throat on
1015996319 at far and near, a deep near budget rejection on 95485182,
and floor, passage or slab failures at the grade breaks. The improved
lattice and walking core alone still left **eight** of eighteen cases
failing across legs 6, 9 and 12. The first failing probes lay 1.875–2.625 m
before a turn; support was 8.398–53.365 mm too low. After preserving each
supporting strip against adjacent runs, all 18 cases pass. [Independent
vertical rays](../../../../../tests/integration/settlement/descent-pressure.ts)
at all seventeen recorded points require residuals under 3 mm, in addition
to the original 8 mm route tolerance. The deeper controls use 6,859–6,955 /
14,397–14,757 / 25,593–25,965 total triangles within the original limits.

The [cold integration](../../../../../tests/integration/settlement/descent.test.ts)
uses the abstract service with real World commands. Independent readers
restore the journal with the same installed lock in reverse package
order. Near and far worker packets cross a real structured-clone transfer
boundary; only the near mesh supplies the live Havok shape. The [actor
probe](../../../../../tests/integration/settlement/descent-walk.ts) starts
on the original land and returns to it without moving the origin or
resetting a pose. On World 50107 (flat, 3 m pitch) and 88031 (relief 6,
4 m pitch), it traverses 1,086 and 1,392 accepted 105 mm steps respectively.
The measured minimum rock at the active crossings is 1.283 / 2.500 m.
Independent rays and optical queries from both heights hit the same
owner's separate floor and roof surfaces at the same XZ.

The first native test incorrectly expected the rounded **station**, not
the actual tick position, to have changed owner. On 88031 (turn 2), the
cut is at local Z = 24.000 m. The actor starts at 28 m and after 38 steps
is still at 24.010 m (display X = 2, Z = −30.01 m). Both the optical query
and native ray see untouched land there and at 24.115 m. At 23.905 m,
both see the approach. The corrected oracle compares every tick to the
plane calculated independently from the placement and station pitch,
in both directions. It rejects predictions one tick early and one tick
late using the very same four observed ray pairs. No controller, mesh,
assigned start, stride, ownership map or clearance was adjusted.

## A constrained throat, not a narrower survey

To keep the exposed arch in proportion while retaining room for a turn,
an installer can request, for example:

```ts
descentSitePack({ fallMm: 4900, gradePermille: 195, bank: "west", throatMm: 4850 })
```

The extra integer is a **maximum clear opening**, 4,600–6,500 mm,
measured **0.75 m inside** the mouth, 1.10 m above the centre of the
nominal floor. It does not specify the maximum width elsewhere along
the cave, or instruct the actor to squeeze through a thinner obstacle.
At that plane the reader casts separately toward each wall in owner
space, using only the actual vault triangles. Both contacts must be
finite, enclose the complete lateral walking allowance and together
fit the grant. This version 1.1 service is opt-in. Omit the property
for the exact previous 1.0 contract. The old 21-packet aggregate,
including indices, ordering, attributes and semantic ranges, and the
previous three installation pins are checked directly. Replacing the
new grant with a nominally compatible old grade fails cold admission.

[Apron](apron.ts) reshapes lateral rows **before** subdivision. Compress
each shoulder around a varying rock bearing, keep the original terrain
boundary, and let the narrowing die away before the crown rather than
squeezing the whole hill. A facet cannot move a walking grade to a new
level. The forward displacement follows a layered mineral phase and
dies away at the sole and both joins. The contour at −3 m, continuing
lower path, actor radius and grade limits do not change. Unit incident
normals vote only on their own material. Sediment follows the continuous
rock orientation, rather than jumping in colour at the floor/stone
triangle classification threshold.

The [section solver](sheet.ts) discards the old interior diagonals of
the concave wall after transporting the rim. For every ordered interval
of the new outline, it selects the split that maximises the **least**
projected altitude over the whole triangulation. Any negative or
degenerate subtriangle forbids that split. At most 32 points require
4,960 split checks and 9 KiB of score/choice storage. A conforming
centroid-and-midpoint refinement shares all exposed joints without
subdividing an edge owned by the unchanged field collar.

Independently of this choice, each final Float32 arch, mantle, approach
and vestibule floor must give a simple projected boundary and strictly
oriented triangles **over 0.5 mm** in minimum altitude. Directed
interior edges cancel; with a simple perimeter and one sign, the
coverage count at any interior point off the edges is exactly one. The
[additional check](../../../../../tests/integration/settlement/descent-aperture.ts)
instead sweeps bounding boxes, tests candidate pairs by separating axes
and measures the neck by horizontal section intersection. Neither proof
assumes the overhanging vault or two superposed underground levels are
single-valued height fields.

A first draft passed all 17 previously damaged grade stations but had
backwards-facing arch or mantle facets on **15 of 21** representations.
One approach was also folded. The 4.90 m slope, survey 3400957021,
showed an apparent overhanging blade on the approach: at detail 16 it
had three wrong-facing wall triangles and five inverted mantle
triangles, and at 32 it had seventeen and eleven. Moving source rows
before refinement cured the inversions, yet a greedy ear cut left a
26 μm projected needle on the held-out east survey 775021 at detail 8.
Both failures remain explicit controls. Do not fix these symptoms with
double-sided rendering, fog, or a relaxed surface test.

The earlier 21 controls now include three throat profiles: 5,500 mm
on the 4.05 m descent, 4,850 mm on 4.90 m, and 6,250 mm on the east
4.45 m descent (207 mm/m; 2.5 m station pitch). Also exercise independent
endpoint layouts 4,600 mm (survey 2471309) and 6,500 mm (1314159).
Across **27** representations the least actual projected height of
these four ranges was **14.705 mm**. For 775021 at 8 it was
**57.133 mm** after choosing cuts over the whole section. The two
endpoint layouts measured about 2.85–2.89 m and 4.45–4.58 m respectively,
not the literal maximum. Folding the mantle while keeping all shared
vertices paired, widening beyond the measured aperture, blocking the
sole, or removing the separating slab must fail. A closed obstruction
away from the walking strip does not authorise a broad refusal.

| Representation | Triangle range | Maximum packed draw arrays |
| --- | ---: | ---: |
| 8, far | 5,891–7,543 | 950,418 bytes |
| 16, near | 12,953–16,481 | 2,076,606 bytes |
| 32, inspection | 25,017–31,137 | 3,923,262 bytes |

The sizes count the two batches' positions, normals, colours and indices,
not metadata, native allocation, GPU residency or mobile performance.
The two cold near walks retain the same observed outbound and return
tick counts as their unmodified grades. The actor uses the cooked mesh,
not the local rendering probe below.

## Reading the profile at eye height

Rebuild the envelopes of the two cold control owners in the isolated Site inspection
frame with the above profile values, survey seeds **95485182** and
**3400957021** respectively, owner `deep`, nine by thirteen stations,
one level, dry approach, and style (period 0.21, richness 0.57, hue 92).
These are isolated geometric probes, not a running World or two equivalent requests. Use
`materializeSiteKarst` with `karst:Karst` at 8/16 for the older fork, and
`materializeDescent` with `fold:Sink` at 8/16/32 for the descent. Require
a successful readback before projecting the actual indexed batches.

Camera positions and targets below are in the local, right-handed
metre frame. Use a 640×360 canvas, vertical FOV 1.08 radians, near 5 cm,
and a 1000 m far plane. Set the opaque clear colour to (0.7, 0.81, 0.91).
Keep a +Y hemispheric light at 0.72, incoming direct vector
(0.75, −0.8, 0.35) at 2.15, exposure unchanged. First inspect with
white, nonmetallic PBR at 0.92 roughness. Then use the
[Site earth and stone finishes](../../../../../apps/client/rendering/site/index.ts)
at 0.91 roughness with environment intensity 0.5 and direct 1, one
`FinishFrame`, `StoneDetail` and `SiteSurfaceDetail`. The second pass
changes the finish, not geometry or light. Wait for scene readiness,
render and read each view before disposing.

- Three-quarter site: (−27, 19, 35) → (0, −2, 1).
- In approach: (0, −0.31, 9) → (0, −2, −1.1).
- Throat: (0, −2.68, −1.2) → (0, −3.18, −14).
- Reverse to daylight: (0, −2.78, −4.65) → (0, −1.9, 1).
- Descent only: on the first elbow look toward the next one.
  At the lower end look back along the lower return. Offset both
  eyes 0.22 m toward the assigned bank, at 1.49 / 1.48 m above
  each measured stage.

Repeat with the same two envelopes and their narrower profiles, and
with the independent 13 × 17 station east survey (775021), across all
three representations. The fixed, isolated Chromium/SwiftShader review
used 104 images for the fork versus wide descent (four common cameras,
two additional descent views) and 114 for the narrowed review: three
profiles × two finishes × three levels × six angles, plus six matched
re-renders of the wide 95485182 near control with Site finishes.
Those six images matched their earlier PNGs byte for byte. The 114
early, folded images are separate failure evidence, **not** controls
for accepting an inverted surface.

Looking through the passage no longer shows a broad, straight dark
lintel across the exit. The previous upper blade on 3400957021 is absent.
The roof-to-side transition is quieter on the return. The opening is
still angular at distance and some long streaks remain on the approach
walls. The exposed crest reads as a regular ridge, with flat gravel in
places and a straight horizon across the edge of the isolated pad.
This is an aperture and contact result, not a claim of finished natural
appearance. The optical harness used isolated assembled owner packets,
not a shipped menu, surrounding streamed views or handset measurements.

## Weathered alternative and loose talus

A host may install `cleftSitePack` beside the original `foldedSitePack`.
Its demand is `rift:NarrowDescent`; its bound recipe is `rift:Sink`.
It is the same route contract with 4,500 mm of fall, a 205 mm/m maximum
interior grade, either bank, a measured 4,850 mm maximum throat width and
a ceiling of 38 detached stones. A custom `descentSitePack` can supply
an integer `talus` of 0–48 with a measured `throatMm`; zero suppresses
loose stones. Omitting `talus` preserves the former `fold` identities.
A talus grant without a prescribed throat, an impossible parcel or a
blocked aisle is not repaired by silently installing the wider route.

[The apron](apron.ts) lifts shared outer crest midpoints identically on both
sheets and displaces arch fan centres toward the approach. It does not
raise the walking floor. [Flank stock](talus.ts) samples the emitted bed,
reserves disjoint discs outside a 2.38 m central stripe and beds watertight
Nature boulders in it. Only four proposals per allowed fragment are tried:
the amount is a ceiling, not permission to obstruct the walk. Every
`talus:<ordinal>:boulder` is real solid stone and participates in the
[measured inspection](check.ts). No external prop or decorative image
covers a missing threshold. A narrow pass does not automatically connect
to distant caverns, change the approach reservation or enable wet levels.

![Dry threshold viewed from the approach](canopy-rock.jpg)
![Looking back from inside after walking through the same portal](canopy-looking-out.jpg)

These Chromium WebGL2 views use [the cold-recovery trial](../../../../../tests/integration/settlement/highland.test.ts)
with seed 88031, pitch 4 m, 24 × 24 stations, relief 21 m, vegetation 0.64,
and only the narrow descent requested. Camera positions → targets in site metres:
(2,0.58,-15.3) → (2,-1.65,-4.5), (2,-1.62,-0.48) → (2,-0.2,-8).
The local camera views complement the separate actual two-way native walk;
they are not ray or clearance evidence. Reproduce the focused checks with
`npm exec -- vitest run tests/integration/settlement/highland.test.ts tests/integration/settlement/descent-geometry.test.ts`.

## Metric interior shoulders

The optional `rift` 1.3 profile fixes **two distinct physical refusals**
on wide mountain surveys without changing the 1.2 reader. To offer
`rift:NarrowDescent` with the new inciser, supply this installation
on the writer, Worker and restorer instead of the older `rift` stock:

```ts
descentSitePack({
  fallMm: 4500, gradePermille: 205, bank: "either",
  throatMm: 4850, talus: 38, throatFit: "metric/v1",
});
```

This is a provider parameter, **not** a new director predicate. The hard
aperture is still a maximum in millimetres at the same eye section. It
does not promise an exact diameter. A talus budget (including zero) and
a maximum span are required. Omitting `throatFit` reproduces the earlier
profile, including cases where no suitable dry mouth can be issued.

- A bulge in the Nature field could cross into the lateral bank term
  between the two ring sections. That term grew with the whole reserved
  parcel. In [the collar](apron.ts) only the positive excess above the
  shoulder now rolls off in physical metres, with a unit initial slope.
  The exterior footprint, the two boundary rings and walking grade are
  not rescaled. The real [section and clearance reader](check.ts) still
  rejects any unsupported, oversized or occluded result.
- Raising a weathered midpoint on a skinny lintel could fold one arch
  child across its sibling. The two arch sides and outer mantle now
  consume one maximum lift per shared edge, derived in projected XY from
  both adjacent faces where present. The 32-corner lintel bound gives at
  most 90 candidate sides. At most 128 mantle triangles wait for these
  caps. There is no additional subdivision, contact owner or support slab.

[Two ordinary cold Worlds](../../../../../tests/integration/settlement/metric-rift.test.ts)
request different incision bearings and opposite interior turns on a
31.2 m relief survey, together with a real river, vegetation and a house.
The old narrow contracts correctly refused both. The separately granted
6.5 m old control proves the surface, native neighbours and both non-cave
draws did not have to change to admit the new narrow passage.

| World seed | Entry | Pitch | Maximum | Old near | New near | New far | Round trip |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 763696 | west | 9.95 m | 4.85 m | 5.245 m | 3.446 m | 3.294 m | 1,732 ticks |
| 764740 | north | 7.82 m | 4.60 m | 4.885 m | 3.304 m | 3.213 m | 1,534 ticks |

Widths are measured on the indexed local draws. The [Havok check](../../../../../tests/integration/settlement/rift-walk.ts)
starts on a signed neighbouring page and crosses retained ground into the
actual incision and back without relocating the capsule. The live window
uses near geometry only. A second detached numerical control substitutes
only the far rock triangles; it cannot authorise a far resident collider.
The **entrance** surface belongs to the original graded survey; no claim
is made to excavate a previously unowned frontier page, wet cave, sloped
pad or arbitrary cliff. These are physical checks, not a new browser
capture or mobile performance qualification.

## Keeping graded strips clear of lattice ties

On some descents the requested incline meets a row of Y samples exactly.
To avoid collapsed faces, the field extractor nudges an endpoint crossing
inwards by one substep. Over a full strip this can produce a narrow wall
across the floor. The ordinary support reader correctly refuses the walk.
Do not turn these faces into floor labels or fill the gap with a hidden slab.

The optional `rift` 1.4 offer keeps the 1.3 metric mouth but uses a separate
installation pin on writer, Worker and restorer. For example:

```ts
descentSitePack({
  fallMm: 4375, gradePermille: 240, bank: "west",
  throatMm: 4610, talus: 17, throatFit: "metric/v1", floorFit: "phase/v1",
});
```

[Field extraction](field.ts) visits the four grade intervals at the chosen
horizontal pitch, including both endpoints. If every sampled height is at
least 16/4096 m from a lattice level, the original frame stays unchanged.
Otherwise fold the heights into one vertical period and centre the frame
in the largest empty interval. One binary translation applies to the
whole density, support and gradient field, not to selected floor faces.
Return the extracted positions to the owner frame before joining the rim.
At most 108 scalar heights need sorting, followed by a single pass over
the shifted vertices. No retries, increased sampling or changes to the
reader's floor, headroom, aperture or face limits are involved.

[Two cold Worlds](../../../../../tests/integration/settlement/phase-rift.test.ts)
first reproduce `Floor` on leg 6 with the exact 1.3 near owner. Both new
operators retain the old throat width at each detail. Detail 32 was
already clear in both Worlds: its complete owner streams remain identical.
A separate 4.000 m fall at 225 mm/m reproduces the defect at detail 8;
3.900 m at 245 mm/m reproduces it on a different ramp at 32.

| World seed | Exterior entry / interior turn | Pitch / relief | Fall / grade limit | Faces 8 / 16 / 32 | Round trip |
| --- | --- | ---: | ---: | ---: | ---: |
| 661241 | east / west | 4.63 / 18.4 m | 4.375 m / 240 mm/m | 8,037 / 15,855 / 29,091 | 1,352 ticks |
| 237499 | south / east | 5.36 / 27.1 m | 5.000 m / 238 mm/m | 9,053 / 17,415 / 31,159 | 1,406 ticks |

[Independent indexed rays](../../../../../tests/integration/settlement/rift-stripe.ts)
sample both shoulders and the interior of each suspect strip. On the
near defect the upward normal component was roughly 0.555; the new
floor exceeds 0.95 and stays within 3 mm of the intended grade. The
[Havok control](../../../../../tests/integration/settlement/rift-walk.ts)
crosses from an adjacent signed page, traverses both shelves and returns.
Each 25-page window matches a separately admitted old profile with a
different fall on the same survey. Only near has a live lease; the coarse
body is an isolated control. This opt-in does not replace the previous
Player import, authorise wet excavation or guarantee every requested
rock volume fits the existing budgets.
