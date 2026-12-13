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
