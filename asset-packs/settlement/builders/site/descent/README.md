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
