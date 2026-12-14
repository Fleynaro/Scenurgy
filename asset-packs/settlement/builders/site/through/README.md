# Daylight traverse

[Site construction](../README.md) · [Versioned service](../../../specialists/site/through.ts) · [Cold checks](../../../../../tests/integration/settlement/through.test.ts)

This optional Site stock replaces a single **dry** terrain pad with two
opposed cuts, both physically open to daylight. It is not a second instance
laid over the first chamber. The original 1.0 contract reserves **only**
the front approach. The exit court is inside the same graded ring. The
opt-in [two-approach edition](#two-public-approaches) extends this
witness to two distinct roads in the same ordinary survey. Neither
version crosses the boundary between independent terrain leases.

## Request

Install `throughSitePack({fallMm:4170,gradePermille:240,bowMm:2750,bedMm:1300,bank:"either"})`
alongside the site's terrain and district providers. A director can then
request `form: "through:DaylightTraverse", uses: ["explore"]` and the usual
polygon, terrain and optional facing constraints. The family is a child of
`site:Explore`. The actual stock binding and route do not belong to the
director sketch. The mechanical values below are **installation** inputs,
not free fields in a saved sketch. Every input contributes to the installed
version, including when rounded footprint sizes coincide.

| Input         | Meaning in the owner's local, metre-based frame                 |
| ------------- | --------------------------------------------------------------- |
| fallMm        | 4100–4500 below both daylight thresholds                        |
| gradePermille | 185–245 mm/m maximum rise or fall on the walk                   |
| bowMm         | 2250–5000 mm excursion on each successive bank                  |
| bedMm         | 1100–1600 mm minimum supported width normal to the path         |
| bank          | First turn to local -X (`west`), +X (`east`) or seeded `either` |

All dimensions are integers. The [envelope](route.ts) converts the maximum
grade and lateral excursions into conservative odd-cell minima before
placement. Finite surveys can be too short for this grant. Rotating does
not relax the requested drop or silently replace a bend with an end wall.

## Construction and checks

The [builder](build.ts) takes two independently sampled
[Nature apertures](../cavern.ts) with their terminal fans removed. It welds
their exterior mantles along a common ridge. The two actual profile loops,
including the last grounded toes, join to a run of alternating skew
sections. Their count depends on protected length and required excursion.
The two ramps and short collars descend and ascend; the winding bed itself
stays level. Floor, wall and arch extents are not guessed from a centre
point. Near and far may change the roof silhouette but not portal grades
or the walking centre line. Two materials carry 13 optical slots.

The [reader](check.ts) has no seed or constructor path. It measures real
stations, recovers the bank, checks every crest, classifies both apertures
and walks the generated face stream. The outer ring must lie on the
pre-existing grade with the expected perimeter, and every inner edge must
have an opposite mate. Flat supports are clipped as continuous ribbons
before any ray checks; the moving body also needs clearance between
station samples. A hidden rise, a low ceiling, wrong bank, narrow parcel
or wet placement must not pass.

The [cold seam probe](../../../../../tests/integration/settlement/through-rim.ts)
checks oppositely wound complete edge chains against neighbouring ground
on all four sides of the transferred parcel. Unlike an index match, this
admits different tessellation on a common straight segment. Independent
rays sample each segment at intervals below 90 mm. The
[native walk](../../../../../tests/integration/settlement/through-walk.ts)
starts once on exterior terrain, follows whole controller strides, checks
the rear landing under clear sky, retraces all input axes and must recover
its original support. Only the retained **near** lease authorises native
Havok; far is a measured drawing schedule, not a second physics surface.

| Cold seed | Pitch | Drop   | Bends | Far / near owner faces | Round-trip Havok ticks |
| --------- | ----- | ------ | ----- | ---------------------- | ---------------------- |
| 830159    | 5.6 m | 4.17 m | 2     | 466 / 1006             | 1620                   |
| 239709    | 6.6 m | 4.50 m | 2     | 466 / 1006             | 2208                   |
| 77193     | 6.4 m | 4.10 m | 4     | 642 / 1246             | 2130                   |

In these cold runs the minimum sampled centre-line clearance on either
drawing schedule exceeded 2.20 m. The largest measured floor-to-grade
residual was below 0.000002 m. These are local World and native walk
observations, not throughput or mobile GPU gates.

## One-approach cold view

Actual Babylon WebGL2 captures of the first request above, not an
isolated model or the default Standard inventory. The installation used
district, contour, orientation and the opt-in traverse. After World
recovery, the whole near survey contained 92,740 triangles in five
batches. Both cameras face the return court, first at the bend and then
at the second opening. The broad entrance still has a cut-bank outline;
the flat central bed and rock material are not a photorealism claim.

![Looking round the first bend under the ridge](through-central.jpg)

![Daylight through the other opening, with foreground rock overhead](through-clear.jpg)

## Two public approaches

Opt into both `throughSitePack(parameters, "opposed/v1")` (service 1.1)
and [portalSitePack](../../../specialists/site/portals.ts) on all three
hosts. The first leases the two exterior stations even if no road is
requested. The second lets a typed, ordinary `World.Generate` ticket
address them. Neither is installed by default. Example sketch links:

```ts
[
  { kind: "connect", from: "ridge", to: "south", distance: 1 },
  { kind: "connect", from: "ridge", to: "alpine", distance: 1, terminals: ["rear", "front"] },
];
```

The first link still means front/front. The second compiles to
`portals:connect(ridge, alpine, "rear", "front")`. Each local sign travels
with its endpoint, even when the router sorts approach pairs. Both
stations are exclusive, dry, level, outside the replacement patch, and
clear of stock and scatter. Inside the pad the reader clips the supported
bed and upright body all the way to the last welded edge. Outside it,
the independent terrain reader measures all incident triangles. A road
tapers to grade at either rim. Neither surface component is evidence
for the other. No synthetic below-ground edge is added to the road graph.

The [exterior cut](outcrop.ts) rolls the upper rock lip and its adjoining
mantle together. The relief field samples each common interior edge once
per incident triangle with identical coordinates; it never splits a seam.
At most six triangles replace each original exposed face. The sky bound
of 1.35 canonical metres still holds on the full projected wall. The
original apron, aperture, vault, foot grade and rim stay put. The cold
reader rejects the previous planar lip even if its bed fits.

[World checks](../../../../../tests/integration/settlement/portals.test.ts)
place two light roles across a no-road transect (seed 556159, pitch 5.6 m,
5 × 15 stations). The two separate road runs occupy Z=3…6 and Z=22…25;
there is no surface bypass. After recovery the native capsule covered both
roads and the underground leg in both directions with **2,390** accepted
ticks from one spawn. Survey contacts and cold optical probes agreed
within 0.000001 m on the centre line. The far / near owner emitted 542 /
1,130 faces; the entire survey transferred 2,794,258 / 4,400,892 buffer
bytes. A rotated rear-only request kept the front dry and unpaved.
A shared station, wet return, incompatible grade or missing authority
cannot silently fall back to a one-door route. A rehashed, geometrically
equivalent reversal cannot replace the signed request.

Run `npx vitest run tests/integration/settlement/{portals,through,site-spatial}.test.ts --maxWorkers=1 --minWorkers=1`.
The two schedules used by World plus the close standalone schedule cover
four envelopes × six pitches × two seeds per edition. This is a bounded
single-survey genesis feature, not a multi-page tunnel, traffic solver,
authored course, forced crossing, automatic town connector or release
benchmark. A director requiring those combinations needs further grants.

The image below is a **different** cold World: replay the first one-approach
request above with `"opposed/v1"`, no requested surface links. WebGL2 near
at 1180 × 780, 92,810 survey triangles, five batches. The camera in local
metres is (-4.1, -0.96, 32.1), looking at (0.24, -1.71, 19.21), FOV 1.02.
The face is now uneven, but the long top edge and straight toe still read
like a quarry. These are not final natural slopes or a mobile visual gate.

![Cold view of the exposed cut and open graded passage](opposed-lintel.jpg)

## Asymmetric chamber with a side walk

Use `throughSitePack(parameters, "alcove/v1")` (version 1.2) with the
same access services as 1.1. This is opt-in at installation time. It does
not add a third public socket. The chamber is an extension of the same
`traverse:floor` and `traverse:vault` surfaces, not another room actor.
It owes a **2.5 m lateral walk** at one inward bank, in addition to the
entire daylight route. The nominal depth, grade limit, first bank,
minimum bed width and excursion still apply. The survey must prove the
whole lateral ribbon, not just the end of a ray.

- [Cross-sections](alcove.ts) retain both sills, every centre crossing
  and every required bend peak. Only the intermediate shoulders shift.
  Each spends 35–65% of its half-turn in Z, and 6–16 percentage points
  more than that in X. Even the tightest authorised chord remains
  shallower than the existing π/4 lateral bound.
- The station seed chooses one of the bend peaks. Only the **inside**
  bank expands, away from neighbouring pads. Its toe is level for
  three successive sections. A varying canopy meets the actual toes;
  it is not a lowered visual ceiling over different collision.
- [Independent inspection](check.ts) reconstructs sections from the
  signed floor triangles. It requires unequal longitudinal spacing and
  exactly one broad inward shelf, then clips its supported bed and
  upright clearance separately. `bay.from` is a measured point on
  `route`; visit `bay.to` and return to `bay.from` before continuing.
  Removing a face, lowering just the roof above the side walk or
  relabelling a 1.1 tunnel cannot satisfy this contract.

At the same permanent survey, road pins and seed 556159 as the 1.1
experiment, the physical half-spans at that turn were **6.074 m
inward / 2.356 m outward**. Cold mesh rays along the centre walk
and detour measured 2.433 / 2.463 m minimum headroom (far / near) and
under 0.000001 m vertical deviation. One near Havok placement completed
both roads, the below-ground crossing, side visit and reverse inputs
in **2,482 ticks**. The owner still used 542 / 1,130 triangles; the
whole survey transferred 2,794,258 / 4,400,892 geometry bytes with
441,780 bytes of near native contact input. These are byte **counts**:
the contact digest changed. Both prior editions retain their pinned
raw geometry. A cold save cannot swap the 1.1 and 1.2 providers.

With the parcel and requirements held fixed at 5.7 m pitch, a 4.49 m
drop, 185 mm/m grade cap, 2.25 m bow, 1.6 m bed and first bank east,
12 further owner seeds put the bay at all four turns. The measured
toe-to-toe span ranged from 7.610 to 8.517 m. Across three schedules
each, the smallest surveyed headroom was 2.409 m. All 36 same-seed
pairs retained the original triangle count and stayed within the
earlier attributed wire charge. These are bounded cases, not mobile
performance results or arbitrary multi-room cave generation.

Reproduce in [the cold World test](../../../../../tests/integration/settlement/portals.test.ts)
and [the deformation controls](../../../../../tests/integration/settlement/through.test.ts)
with the command above; set `SCENURGY_REPORT_SETTLEMENT=1` for counts.
