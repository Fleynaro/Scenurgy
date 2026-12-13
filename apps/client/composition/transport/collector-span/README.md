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
