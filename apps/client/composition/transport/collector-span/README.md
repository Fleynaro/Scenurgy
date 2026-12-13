# Detached cross-section over surveyed water

[Transport composition](../README.md) · [Reader](index.ts) · [Native cross-sections](native.ts) ·
[Integration and counterexamples](../../../../../tests/integration/spatial/wet-collector-cross-section.test.ts)

Use `measureWetCollector` for physical feasibility **before** any choice of
ownership. Its inputs are one complete [indexed local Site read](../grade-replay.ts)
(with wet-course extraction), one real [Routes](../../../../../asset-packs/routes/roadway/README.md)
single-edge interchange with bridge underlay, two separately built roadways in
the same frame, and required bearing length, headroom and freeboard in mm.
Build one LOD at a time. It returns measured metres and work count, or no
candidate for an unproved, obstructed or exhausted read. Cancellation propagates.

- Both outer road pieces must be level on measured dry ground and meet opposite
  ends of the deck. Each cut needs the whole carriageway socket and both
  pedestrian sockets. Independently test each labelled running strip against
  the actual indexed geometry and each full corresponding solid rectangle;
  paint proves nothing. Widths follow the existing symmetric flush collector
  domain at one survey pitch. A missing original street outlet is **not**
  permission to replace it with an approach.
- The two full-depth bearing planes and longitudinal sides are checked in
  render and contact. One metre through the middle must cross actual
  upward-facing fluid across the full width. The reported freeboard is to
  the highest clipped fluid surface under this assembly, not an inferred
  water level. Both dry seats include the specified minimum bearing inside
  the span in addition to the complete approach. Terrain, prior roads and
  surrounding owner envelopes remain independent obstructions.
- This synchronous, local read shares at most 8,192 examined faces across
  all supplied render, contact and terrain streams, with the existing
  per-rectangle coverage bound. It transfers no new World geometry.
  Coordinates must be exact in the finite literal frame. No pier, girder,
  rail, curved or sloping deck, vehicle simulation or load rating is certified.

Run `npx vitest run tests/integration/spatial/wet-collector-cross-section.test.ts`.
Seeds 31007 and 9811 use recovered real wet terrain on different axes, spans
34 and 36 m, lane widths 3 and 3.25 m, two 1.25 m sidewalks, 0.75 m dry seats
and measured freeboard 1.5 and 1.75 m. The latter has no divider paint.
Those three detached modules do **not** join the original narrow outlets or
appear on Continue. There is no Director operation, branch activation or F11
writer here. A city link would still require bilateral open-collector custody
and a registered, independently replayed full-width wet crossing, including
all affected signed pages and their unchanged allowances. The existing
[narrow wet bridge](../native-bridge.ts) has neither of those rights.

## Do existing districts actually issue these openings?

No. [Paired-bank counterexamples](../../../../../tests/integration/spatial/collector-banks.test.ts)
use ordinary World generation and independent checkpoint replay, not supplied
endpoints. The two districts each have two occupied addresses. The nominated
pair of transverse T junctions faces across the same named river. One metre
of indexed fluid spans the requested width between them in both cases.

| Seed  | Span axis | Rim gap | Inward lanes per junction | First 750 mm of soil beyond each rim, low / high bank |
| ----- | --------- | ------- | ------------------------- | ----------------------------------------------------- |
| 31007 | Z         | 68 m    | 2 × 3 m                   | 0.966–1.110 / 0.844–1.064 m                           |
| 7376  | X         | 54 m    | 2 × 3.25 m                | 0.954–1.055 / 0.721–0.837 m                           |

The first failure is the contract: the signed T admits the inland branch and
both longitudinal arms, not an exit towards the river. Both LODs agree. A
complete, level solid square at 1.545 m is not evidence of an open road: each
river-facing return is 0.12 m of flush edging plus 1.13 m of clear walk. The
terrain imposes a second, independent failure. Measured render and contact
elevations over the full shoulder-to-shoulder width vary within each dry
strip; none can support a matching horizontal 0.75 m deep approach on a
0.795 m bed. These are signed edge samples, not a pier or span survey.

A future version must reserve both halves **before** generating the occupied
districts. Pair two explicit district permissions at opposing signed stations,
including the conserved road and walk widths, grade and river identity. Reserve
the prospective cut/fill and level seats against every affected parcel and
neighboring page. Only then may replay prove a new fourth arm at each T and
independently verify the intervening wet span. No old cap, doorway or bearing
can be rewritten by this read. Page and exact-face limits remain unchanged.

## Measure an occupied collector joint

[The optional read](mated.ts) is the positive counterpart to the closed
river-facing returns. Call `inspectCollectorJoint` with one original or
recovered World journal, a frontage group, **two adjacent signed station
addresses** in either order, hard per-lane and per-clear-walk minima in
millimetres, a horizontal bearing length per side (250–1000 mm in 125 mm
steps) and a cancellation signal. A successful `AlreadyJoined` observation
is an occupied connection. It is **not** a free opening, a geometry edit,
a bridge seat of any structural depth, a new reservation or permission to
publish. Use `current()` before relying on the transient read.

The read requires an authenticated single-birth Site, existing signed motor
junction and ordinary adjoining strip in the same district. The narrow
receiver covers two otherwise unoccupied exterior pages and half-metre
pitches. It proves both travel strips, both flush kerbs and both clear
footways on either side in near/far render geometry and the original
physical contacts. It never rebuilds a contact from the far visual tier.
One page must own the full, level soil collar across the seam. The same
8,192-face measurement limit, exact rectangle bounds and original 3 MiB
per-page charges apply. A missing side, protected landing, off-grade soil,
third-page requirement or unmeasurable receipt returns no evidence.

The [bank and joint tests](../../../../../tests/integration/spatial/collector-banks.test.ts)
cover longitudinal and transverse arms, both horizontal axes and reversed
cold reads. On flat sites, seeds 9811 and 7376 give 3 m and 3.25 m per
lane and approximately 1.13 m of clear walk. The read checks each delivered
Float32 cut without rounding up to the nominal width; the small difference
in the strict minimum test is numerical, not a distinct sidewalk design.
The observed ground is level 750 mm **along** each side of the join,
45 mm below the existing running surface. This is not a test of a new slab.

## Reserve two open dry ends in a fresh Site

This is a **different, opt-in street provider**, not a reinterpretation of
the occupied T junctions above. The [exact installation](../../site/urban-seam.edition.ts)
`collectorBankCatalog` pins `streetjunctions@1.1.0`; Standard and every prior
lock retain their closed returns. Use `siteDraft` on the original World
generation request. On each of the two frontage declarations supply
`subdivide: true`, `collectorLane`, `transverseLane`, and the same
`bank: { river: "brook", between: [[-19, 15], [-19, 24]] }`. The coordinates
here are the example's outer junction centres, **not** water or bridge ends.
This projects to two `streetjunctions:bank(group, path, river)` demands.
Order and path reversal are immaterial. There is no menu or default change.

- [The paired reservation](../../../../../asset-packs/settlement/site/regions/collector-banks.ts)
  accepts one bilateral pair on adjacent disjoint signed rectangular grants.
  Both name the real intervening river and the same transverse lane width.
  The aligned junctions are 9 or 17 stations apart, face out from page
  edges and retain the necessary lateral collar on each page. Pitches are
  multiples of 0.5 m within the existing collector domain.
- Each side needs a fully dry, naturally level three-by-three collar at
  the same original road bed. A plot, landing, prior road, forbidden
  station or unsupported grade cannot supply it. No bank earthworks or
  automatic cutting back of an already-built sidewalk. The ordinary
  receiver charges the actual junction and terminal pages (no other
  building owner on them), still within 3 MiB each and the unchanged
  300k work ceiling. These are bounded signed reads, not a map scan.
- The actual Routes network now clips an additional transverse arm from
  each four-way hub to **one** new dry station. The outward ends stop at
  their far edges with two running strips, two continuous footways and
  flush edging. The opposite ends are **not joined across the water**.
  These surface preparations give no span authority, structural bearing,
  freeboard, retaining walls, loading, or traffic simulation.

[Cold tests](../../../../../tests/integration/spatial/collector-banks.test.ts)
check both outward cuts and inward page seams independently, from indexed
near, far and native collision data. On level terrain, seeds 31007 (Z) and
7376 (X) preserve two apartments and two shops per World. Their two lanes
are 3 m and 3.25 m each respectively, with 1.12999 m or more of measured
clear walking width per side in both cases. Both samples have a 45 mm
surface rise on a zero datum and 750 mm of verified, level ground on
each side of each free rim. The unconnected distance is 51 and 54 m
respectively. Turning on untreated relief is refused, not silently graded.

Negative requests leave the immutable head and view untouched, with no
event batch and no terminal command receipt. An unresolved command may
still have a live retry claim. This is not a successful checkpoint, and
the test never drops the claim to force an apparent save.

## Can these two fresh banks take a Routes span?

The [replay comparison](../../../../../tests/integration/spatial/collector-reach.ts)
is **test-only**. Run `npx vitest run tests/integration/spatial/collector-banks.test.ts -t 'prepares both'`.
It adds no owner, edit or permission. Both Worlds still have four original
addresses and a river with no bridge after the independent cold read.

**Flush to the existing dry tips: no.** The Routes builder accepts both
lengths and delivers carriageway and foot sockets of the right widths.
At all three Routes LODs, 120 mm of pavement plus 200 mm of deck would put
the bottom 275 mm **below** the soil and the maximum observed water surface
(both zero). The test measures the actual render and contact underside over
each full-width 750 mm bank seat and a full-width metre over indexed water.
That is already enough to disprove clearance. The whole underside query also
exhausts its 48-face rectangle bound; the local negative witnesses are not
a substitute positive receipt.

| Cold Site | Tip gap | Level dry reach from each tip | Run on short side after seat | Required peak grade there |
| --------- | ------: | ----------------------------: | ---------------------------: | ------------------------: |
| 31007, Z  |    51 m |              33.375 / 7.875 m |                      7.125 m |                     8.42% |
| 7376, X   |    54 m |              27.625 / 10.25 m |                      9.500 m |                     6.32% |

Dry reach counts complete, consecutive 125 mm strips across the entire
pavement width on both the near and far soil and the original contact.
Grades are for those conservative lengths: with 125 mm freeboard the rise
is at least 400 mm, and a cubic ramp with level ends peaks at 1.5 times
its mean grade. At the tested 5% limit at least 12 m is needed per bank.

**From the hub rims instead: detached geometry only.** Rounding the target
elevation upwards to a 1/128 m step gives +0.4453125 m. Whole-metre eased
runs of 13 m leave a 42 m or 46 m deck. On each LOD, the proposed native
deck passes the [exact section reader](native.ts) on its emitted Float32
planes. Both ramp ends have measured contact widths; the two roads and
their paired walks mate to the deck. That is not a supported crossing.
The ramps occupy both existing flat outer stations, start 75 mm into
original ground and leave the deck underside over 125 mm above unmodified
soil. The current [wet reader](index.ts) requires exact analytical ticks,
level approaches and level support; nominal 120 mm is not an exact tick.
The legacy writer accepts neither these signed locations nor this width.

A future **original-generation grant** would need bilateral consent to
replace those planned outer flats before publication, with the two hub
rims and every protected entrance immutable. Limit this first design to
a single intervening page and the two hub pages. Pavement ends half a pitch
beyond the station, but terrain quads belong to their low-axis sample:
the first half-pitch of the low ramp needs that adjacent land owner too.
Require graded dry support under the actual ramps, abutments under both
seats, unchanged water, bounded obstacle checks and one replayable owner for
both approaches and the deck. Keep the existing charges, route contact,
optical coverage and independent cold checks. If any fail, nothing publishes.
This design does not permit editing a saved district.

## Detached bearing estimate, not authority to excavate

[The test-only support check](../../../../../tests/integration/spatial/collector-foundations.ts)
compares the same two restored Worlds with the independently packed ramp
and span projections. It reads both original signed hub pages and their
one middle page. On both LODs and the original solid ground it measures
the first half-pitch against the low hub's actual soil, the remaining dry
footprints against the middle owner and rejects water through either
bearing. The other hub still owns its unchanged street connection.

Each 13 m ramp gives seven actual downward-facing chord pairs; the measured
draw and contact must agree. A [retaining body](../../../../../asset-packs/settlement/transport/swept-bed/README.md)
reverses precisely those facets, not the sampled centre line. Its minimum
125 mm thickness under a 75 mm entry intrusion needs a **250 mm proposed
cut** on the requested 125 mm grid. Two separate 750 mm abutments under the
span would sit on the original flat soil. The three render tiers retain
identical independent physical meshes. No cut, soil bearing at depth,
earthwork rights or structural rating have been established.

| Cold axis | Dry soil owners in increasing order | Faces read (LOD 0) | Route arrays | Support arrays | Existing middle page + both array sets |
| --------- | ----------------------------------- | -----------------: | -----------: | -------------: | -------------------------------------: |
| Z         | (-3,1), (-3,2)                      |              5,644 |    106,068 B |       29,760 B |                              298,214 B |
| X         | (1,-3), (2,-3)                      |              5,776 |    112,500 B |       29,760 B |                              295,642 B |

These are the detached geometry check's examined triangles and raw typed
array bytes added **without** deleting any old data. Not final packet
sizes: future retained cuts, ownership metadata and actual transfer
layout still require independent charging under the original ceiling.
A missing first owner, extension into the wet strip, only 125 mm of cut,
a one-byte reserve deficit and a 31.25 mm collision-only tear fail the
comparison. No World writer, save format or default profile is changed.

## Prepared dry substrate study (not a World write)

The [fresh preflight](../../../../../asset-packs/settlement/specialists/site/prepared-band.ts)
links two unregistered test editions: `habitat@1.9.0-prepared-dry.1` owns
`foundationBand: prepared-dry/v1`; `streetjunctions@1.2.0` owns the
bilateral question. Neither can commission work by itself. Each Director
`streetjunctions:prepare` term names the **same** group, path reference
and river as its own bank term, then the run measured from the hub rim,
finished bearing depth and maximum cut (all in mm). Both groups must agree.
Admission requires the original hard command on a live, empty, unbranched
revision-zero timeline. A saved plan, a matching label or an allowance
alone is insufficient. Only a private survey projection removes the two
already-consumed study terms. The ordinary Site writer rejects this command.

The existing volume, lane and hub grants bound the XZ footprint and legal
elevation envelope, but the old ground is only a **surface**. It cannot
establish natural bearing capacity. The new profile specifies a constructed
125 mm layer, on the original full-width dry plane, under the requested
load face. Both runs including the untouched outer 750 mm abutment reserve
must fit the two dry stations. The [detached probe](../../../../../tests/integration/spatial/collector-substrate.ts)
checks the original near/far draws, contact and water before building.
It reuses the retaining builder, with three closed owner-local pieces:
the first half-pitch on the low hub page and both remaining rectangles
on the middle page. The high hub page stays unchanged. A separate read of
the same original command checks all six oriented planes and a single
closed positive-volume indexed shell per piece on draw and contact,
without consulting the constructor's section list.

| Axis / seed | Both 13 m×pitch seats | Constructed volume | LOD 0 faces examined | Original three pages + layer arrays (bytes) |
| ----------- | --------------------: | -----------------: | -------------------: | ------------------------------------------- |
| Z / 31007   |                221 m² |          27.625 m³ |                4,470 | 128,572 / 167,762 / 167,490                 |
| X / 7376    |                234 m² |           29.25 m³ |                4,550 | 131,548 / 158,758 / 128,892                 |

Both request a 250 mm seat drop; 375 mm is necessary including the new
layer. Total additional raw arrays across owners: 8,064 / 6,192 / 4,320 B
for LOD 0/1/2. These are not final packet sizes. No existing ground is cut,
no route lifted, no foundation installed and no bridge published. A future
writer must bind both commissions in the original fresh terrain batch,
replace only the admitted approach and excavation masks, retain the
untouched outer collar and liquid, and prove the resulting grouped loads,
apertures and contacts independently again on cold replay.

Reproduce with
`npx vitest run tests/integration/spatial/collector-banks.test.ts -t "commissioned ground band"`.
The controls include reversed scopes, foreign command or copied provider,
lost half-pitch, moved physical ground, wet overreach, missing consent,
insufficient cut, clipped render, torn solid, reduced byte cap and cancellation.
