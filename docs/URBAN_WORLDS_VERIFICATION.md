# Urban Worlds: functional verification index

This is a branch handoff, not a whole-world or streaming sign-off.
The combined runtime is [32b801d](https://github.com/Fleynaro/Scenurgy/commit/32b801df28fbd08f29b1a19fa1215463cb140627)
(tree `513a0818c110e50699aa0ea98fe71090d4029a5d`) on `feature/urban-worlds`;
it is not a merge into main. Evidence was collected at the checkpoints below.
The [plan](URBAN_WORLDS_PLAN.md) retains the broader acceptance criteria.

## Reproduce the working slices

Open `/generation.html` and select **Example → Generate**. Coordinates are
signed Page X:Z. Use Near geometry and HD materials for the ground review.
The four historical editor smokes use Compact · 896 m; the close night
capture uses Detail only. These are review windows, not editor restrictions.

| Workflow | Starting evidence | What the gate actually proves |
| --- | --- | --- |
| Modern | **Hillside homes** 909 at −1:1; **Tram boulevard** 273 at 0:0; **Beachfront promenade** 588 at 1:1; **Snowbound neighbourhood** 6225 at 0:0; **Freeway and construction corridor** 1169 at 1:−1; **Island causeway** 1409 at −2:0. Use the [six-window settings and commands](URBAN_WORLDS_EDITOR_QA.md#reproduce). | Six real editor/worker starts and 32 targeted tests at [52c3e2f](https://github.com/Fleynaro/Scenurgy/commit/52c3e2f89e6d8570aa42b0c9630760afb3dd0e04). The freeway JSON round-trip, Preserve with density zero, Snowbound's 0.86 global / 0.25 yard cover, and a short Fly strafe are distinct checks. The later period snapshot matches the earlier ledger for all seven signed packet cases (14 sampled pages), not all possible modern scenes. See [transport and terrain evidence](URBAN_WORLDS_EVIDENCE.md). |
| Timber Merchant Town | Seeds **1877** and **4247**, page 0:0, Single page. | [Editor](../tests/browser/timber-town.spec.ts), [signed owners](../tests/integration/vector/timber-town.test.ts) and [cartways](../tests/integration/vector/cartway.test.ts). One pinned inn and a well; the other frontages are generated. Measures the actual threshold, cart aisle, market standing space and garden access. The authored fork joins; a separate inferred spur in 4247 ends short. |
| Warm Masonry Hilltown | Seeds **342** and **425**, page 0:1, 3×3. | [Editor](../tests/browser/masonry-town.spec.ts) and [signed surfaces](../tests/integration/vector/masonry-slice.test.ts). Both layouts use the authored street drawing with no building pins. Three probe tracks check support and headroom from the lower street through the stair to the upper arcade. Preset rises are 0.34/0.35 m. The 1.20 m witness is a separate test surface, not a taller preset. |
| Medieval Croft Hamlet | Seeds **3301** and **7201**, page −1:0, Single page. | [Editor](../tests/browser/rural-town.spec.ts) and [plot/owner checks](../tests/integration/vector/rural-approach.test.ts). Signed gates connect to dry lane and workyard surfaces beside the longhouse, byre and growing strips. A protected strip and zero settlement density reject infill. A requested watermill is refused, not substituted. |
| Double-wall Borough | **829**, page 0:0, 3×3, authored `Low-trace` and `High-trace`. [Auto 1024](../tests/integration/vector/enclosure-map.ts) imports another drawing with warm masonry and a straight approach; it is not a second named example. | [Editor](../tests/browser/enclosure.spec.ts) checks both drawings, JSON and source-linked rejection. [Geometry](../tests/integration/vector/enclosure.test.ts) checks five support tracks at the two arches, clear height, both outer strips, crop and signed ownership. The road alone bears the centre; it does not stack on another full stone sill. |
| Period night | **Timber Merchant Town**, seed **1877**, page 0:0, Single page. Choose **Day** or **Night** and Generate at each hour. | [Attachment](../tests/integration/vector/period-sites.test.ts), [stock](../tests/unit/vector-period-lights.test.ts) and [live-light policy](../tests/unit/vector-street-lighting.test.ts) are tracked. The close Babylon check used a diagnostic camera on the same actual wall fixture at about 3.1 m. Day had no active spot; night had one. Disabling just the spot in that scene removed a small warm patch on the stone, leaving the visible wick. It was a one-off browser capture; the diagnostic camera and pixel A/B are not checked-in browser tests. |

Exact medieval settings, exclusions and the limitations of each proof are
in the [historical handoff](MEDIEVAL_SETTLEMENTS_HANDOFF.md). Do not rename
the Auto fortress fixture a whole second historical style: enclosure and
building tradition are independent inputs.

### Tracked test entry points

From the checkout root, with the repository's Node 22.16+ (22.x)
dependencies and Playwright Chromium installed, in Bash:

```sh
export SCENURGY_URBAN_QA=1
npx vitest run \
  tests/integration/vector/{urban-packets,river-transport,river-rail,shore-horizon,era,cartway,timber-town,masonry-slice,rural-approach,enclosure,period-sites}.test.ts \
  tests/unit/{vector-period-lights,vector-street-lighting,vector-streaming}.test.ts \
  --minWorkers=1 --maxWorkers=1 --testTimeout=120000
npm run test:browser -- \
  tests/browser/{urban-worlds,timber-town,masonry-town,rural-town,enclosure}.spec.ts \
  --project=chromium-reference --workers=1
```

These are reproduction commands, not a new combined run. The
[editor QA protocol](URBAN_WORLDS_EDITOR_QA.md#reproduce) also records
a smaller build of the real editor and worker used for the generation
smoke. That harness does not validate Vite chunk delivery or hardware FPS.
The environment flag enables the opt-in tests; the
[Linux gamepad workaround](../tests/browser/README.md) is optional.

## What remains open

- **Transport:** native road decks and dry approaches are verified for the
  18, 52 and 128 m water-width fixtures. The 128 m case has a longer
  physical deck because it reaches dry bearings. The 160 m *water-width*
  automatic crossing is refused. The dedicated streetcar crossing needs an
  independently connected motor detour; otherwise a shared crossing may
  remain. There is no heavy-rail grade/gauge, arbitrary bridge-width or
  vehicle-driving sign-off.
- **Historical access:** threshold, route, tread, footing and headroom
  checks measure geometry. They do not certify player traversal, room
  interiors or simulation. No generated watermill, fitted stair from
  borough street to wall walk, or keep-to-market route is demonstrated.
  The live night visual A/B still lacks a tracked browser regression.
- **Visual distance and weather:** bounded parasol silhouettes now persist
  across the native window edge ([proof and limits](../asset-packs/generation/terrain/README.md#shoreline-shade-at-the-native-window-edge)).
  Other shoreline props and tree silhouettes can still drop abruptly;
  neither the shade geometry nor its shadow is faded. Some distant
  façades repeat. The
  Snowbound shelter changes sampled terrain pigment; it does not prove
  convincing snow clearance on every street or smooth winter LOD changes.
  Byte counts refer to transferred pages or whole editor windows as
  labelled, not VRAM, device FPS, or maximum content over an entire map.
- **Streaming:** the short editor strafe is not a city flight. The separate
  [084e811 matched-flight protocol](https://github.com/Fleynaro/Scenurgy/commit/084e81181408db0d89e29874c3af7b7a9438a631)
  pins the newer runtime and a comparison candidate. Acceptance still needs
  comparable P50/P95 crossing waits, frame pacing and peak memory over the
  full trajectory. Neither this index nor the protocol promotes that
  candidate to the urban branch.
  The [a7e48c0 host-pressure sampler](https://github.com/Fleynaro/Scenurgy/commit/a7e48c0d68f46e4307703f8d18c6193a761a3dba)
  is an instrumentation follow-up on that separate track. It explains why
  two stock attempts were excluded; neither a candidate flight nor a
  matched pair started, so it supplies no comparative timing result.

Two later targeted fixes retain [beach shade silhouettes at the Horizon
seam](https://github.com/Fleynaro/Scenurgy/commit/bc9939b31405c140dfd00a115fcd5230fa7ffcec)
and [align distant house window rows and eaves to the native
plinth](https://github.com/Fleynaro/Scenurgy/commit/e5bd99eed7bae2139913706bf5112cfe40efc771).
The [horizontal aperture audit](URBAN_HORIZON_APERTURE_AUDIT.md) documents
the remaining mismatch around entries and two candidate layouts; neither
layout is implemented. These visual fixes do not establish flight performance.
