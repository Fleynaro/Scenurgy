# Daylight traverse

[Site construction](../README.md) · [Versioned service](../../../specialists/site/through.ts) · [Cold checks](../../../../../tests/integration/settlement/through.test.ts)

This optional Site stock replaces a single **dry** terrain pad with two
opposed cuts, both physically open to daylight. It is not a second instance
laid over the first chamber, a road planner or a second public connection.
Only the front approach is reserved in the transport survey. The return
landing is inside the same graded ring. A route which must connect two
independent roads or persist across independent chunk owners needs a
multi-port reservation, a shared vertical clearance corridor and a signed
joint with a reciprocal owner on both sides before their terrain retires.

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

## Cold view

Actual Babylon WebGL2 captures of the first request above, not an
isolated model or the default Standard inventory. The installation used
district, contour, orientation and the opt-in traverse. After World
recovery, the whole near survey contained 92,740 triangles in five
batches. Both cameras face the return court, first at the bend and then
at the second opening. The broad entrance still has a cut-bank outline;
the flat central bed and rock material are not a photorealism claim.

![Looking round the first bend under the ridge](through-central.jpg)

![Daylight through the other opening, with foreground rock overhead](through-clear.jpg)
