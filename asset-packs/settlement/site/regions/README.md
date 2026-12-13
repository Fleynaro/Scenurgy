# Signed frontage planning

[Regional boundary](../frontier.ts) · [Spatial survey](../README.md) ·
[Tests](../../../../tests/integration/settlement/site-frontier.test.ts)

The [planner](index.ts) takes two independent inputs. A **host** supplies a pinned
`RegionalGrant` and the verified boundary graph. An **author** supplies disjoint
`FrontageZone` demands. A camera position, a pre-existing house and a rendered path
are not grants. This is a construction planner: its result alone does not write a
World, place a character, authorize an action or certify a native contact.

Coordinates are signed stations in the original survey pitch. Half-open survey
rectangles set the work limit; a [district outline](#polygon-bounded-districts)
can narrow the buildable region within one rectangle.
A functional type such as `site:Shelter` and a count interval suffice; a storey interval
or a regional palette can narrow the options. The solver searches actual dry street
landings, checks both construction tiers and reserves an entire graded pad and apron.
Original assigned roles never move or count as infill. Previously applicable type
ceilings include the proposed owners. The [readback](plots.ts) checks complete recipes,
counts, street bearings, reservations, high overhangs and vertical clearance without
using placement scores. A failed minimum produces no partially granted district.
After all minima are measured, optional infill may spend the remaining placement
and stock work, but exhaustion cannot void the last fully checked layout.
[Mixed streets](../../../../tests/integration/player/metro-mixed-infill.test.ts)
exercise independent authored axes, unpinned bus and lorry services, varied
Building stock, exact cold readback, and an unmet mandatory-count control.
Adding stock still requires measurement and publication verification; retaining
the checked prefix neither promises the upper count nor certifies an optimum.

Only the declared station areas are scanned: at most 16 zones and 16,384 stations
in total. The original edition permits 48 placements and one building per 8 × 8
detail block; later grants can authorize [a second owner](#subdividing-urban-lots-without-sharing-foundations). There is no array for
the distance between regions. Water, other streets, excluded areas, the original
survey and its first halo are protected. The planner needs an actual dry street
port. In the original regional edition the local survey must already supply it.
[Dry approach derivation](#dry-approach-derivation) can solve an omitted outlet
before the first commitment. Neither profile may break a closed boundary, use a
flooded road outlet or create an independent city with a new road graph.

### Local stock and signed substrate authority

The [eligibility contract](plots.ts) requires a dry, additive provider
with an entrance or use approach. An active local type whose installed
providers **all** lack that contract cannot be repaired by trying a
different order of parcels. After validating the grant, zone format
and work limits, the [planner](index.ts) returns `Unsupported` once
and records `missing_signed_provider`. It does not infer a hard
incompatibility from an unknown name, absence of local stock or a failed
geometric fit. Valid stock still goes through the same measured search.

This distinction matters for a subtractive ground joint. The
[retained landscape](../../builders/site/landscape.ts) can retire the
whole original support pad. The [signed reader](../../builders/site/frontier.ts)
does not have that authority. Emitting a cavern on top of those unchanged
quads would leave its descending mouth sealed. A future grant needs to
identify the full dry cut, its halo and ownership across affected pages,
verify its collar, replaced faces, open approach and preserved protected
support against actual indexed geometry, and replay on the exact lock.
There is no signed cave placement in this edition.

The [cold basin test](../../../../tests/integration/settlement/signed-basin.test.ts)
pins the successful dry frontage packets and the separate negative
request on the same scope. In another request it checks a retained
underground gallery and a distant river from one unmodified World.
The [25-page reader](../../../../tests/integration/settlement/signed-basin.ts)
measures the shore on both tiers, the road on both sides of the
neighbour seam and collision-free liquid at the same seam. These are
two physical walks, **not** one continuous navigation between the survey
and a distant cave.

### Unpainted exterior: present boundary and proposed policy

The Standard reader can restore dry land on either side of an unpainted far
edge. That is not evidence of a regional settlement decision or permission to
add one. The [unpainted frontier regression](../../../../tests/integration/settlement/site-unpainted-frontier.test.ts)
starts with one genuinely committed road mouth and a different, unpainted
corner more than 100 km away. Across two held-out axes it reads first from
opposite sides through separate worker leases, recovers the same indexed
terrain seam, and measures support on both sides with Havok. The unchanged
25-page resident window contains no road or premises. The detached road reader
accepts the real retained mouth but rejects both that same mouth retargeted to
a distant page and a newly invented outlet name. The archive does not change.
This is a negative authority control; it does not generate a novel road.

The [detached discovery recipient](../../../../apps/client/composition/site-discovery.ts)
now exercises the first bounded, nonpublishing step. The host supplies an
explicit immutable [policy](discovery-scope.ts) with a capability, exact
world, seed, catalog and coarse partition, closed boxes and independent
sample/page/byte limits. Either neighbour order names the same edge. Preserve,
forbid, stale or mismatched authority have no geometry result. This is a host
policy for a trial, **not** a director policy admitted to World history.

[The first crossing provider](discovery-crossing.ts) fixes one dry entrance
and tries its straight transverse span to a dry exit across the same
existing river, keeping all sampled ground and water stages. It refuses
closed stations, existing roads, a longitudinal or separate wet crossing,
unmeasured neighbouring occupancy in the Site frame, an over-grade approach
or insufficient water clearance instead of changing a committed bank.
It builds real Site path, ramp and deck geometry in private page scratch,
separate from signed worker and resident receipts. It offers no solver for
bends, new river siting, novel settlement counts, loading or publication.

The [crossing integration](../../../../tests/integration/settlement/site-regional-discovery.test.ts)
opens two Standard Worlds through `World.Generate` with actual retained river
ports and no bridges. At 1,000,003 stations (about 4,125 and 5,375 km at the
tested pitches), opposite cold read orders produce identical edge, station
and mesh fingerprints. Both trials touch just two detail pages, charge 300
terrain samples including page halos and use up to 532,036 encoded geometry
bytes; none of the intervening map is generated. In private Havok scenes the
standard capsule walks 24.75 m and 32.25 m each way (472 and 616 input ticks
respectively, out and back without resets). The usual signed terrain still
contains no road or bridge and the saved World is unchanged. The ordinary
player can now call the recipient only through an explicit
[regional preview review](../../../../apps/client/player/README.md#preview-a-regional-crossing-without-saving-it).
The [application requirement](../../../../apps/client/composition/site-preview.ts)
pins the selected entrance and incident region pair to the active World;
the [private renderer](../../../../apps/client/rendering/site/discovery-preview.ts)
walks both directions on those same projected meshes before showing them.
Planning and mesh generation both run through the [same bounded Site
compute transport](../../../../apps/client/compute/site/README.md#regional-crossing-preview).
This modal owns no separate worker pool, never swaps a resident bank and
does not enter a writer. Ordinary `G` retains its existing source and work limits.

## Detached settlement scouting

[The settlement scout](discovery-settlement.ts) accepts an abstract usage,
count and optional floors, palette and ungraded-ground slope limit under the
same independent incident-region policy. It receives **no** lot, route or
entrance coordinates. A broad policy defines permission, not work: each scout
examines just the chosen incident pair, at most 512 addressed terrain reads
per pass. Protected stations, previously observed water and missing terrain
are different outcomes. A missing or non-finite observation returns
`IncompleteContext` and its exact signed station; lack of a checked layout
is not a proof that the land can never be inhabited.

The producer ranks short connected dry spines by contiguous length, measured
ground grade and a stable edge seed. It checks four at most and offers up to
two mutually exclusive layouts. The midpoint of the actual shoulder height
range minimizes maximum proposed cut/fill, within the existing frontage
limit. Only private scratch receives a prospective level bearing, so every
door apron on that frontage can meet the same datum. The original terrain
and all signed ports remain untouched. Use the ordinary lot resolver and
independent Native stock/door/apron verification; do not synthesize a house
or turn an unknown field into a level pad. Each result counts the real
planned footprint and intersected detail addresses, without emitting or
allocating those terrain pages. Native stock charges are calibrated protocol
allowances from the existing provider verifier, not mobile performance.

[The focused cold check](../../../../tests/integration/settlement/site-regional-settlement.test.ts)
uses seed 809253, 4.125 m pitch, and opposite orders around the edge at
X = −1,183,872, Z ≈ 1,000,000 (about 6,392 km from start). It finds the same
two alternatives, each with two actual Buildings lots, 76/72 footprint
stations and 3/2 intersected pages. The observed prospective cut/fill is
0.141/0.239 m; real adjacent grade at Z = 1,000,013 varies from 0.571600 to
0.588841 m, which explains why an ungraded road lip cannot stand in for a
measured frontage. On a different pair the retained river supplies 20 wet
stations and no checked layout. A zero ungraded slope bound limits all 14
probed spines on the dry pair. An independent 36 m relief survey (seed 154207207) limits 13 of 14 lanes under the native grade alone and offers no
checked layout. `SCENURGY_REPORT_SETTLEMENT=1` prints the exact station and
stock measurements during this test.

The wet control retains the measured exit `(16, 24)`, outward `+Z`, stage
0 m. The existing [field](../frontier.ts) selects its side lane only within
the survey's transverse band, then preserves the outlet stage where the
canonical lane distance is zero; that axial continuation supplies the
actual wet observations near Z = 1,000,000. The held-out far corner on the
other pair has 512 dry observations with different heights. This evidence
does not establish that all retained river profiles propagate correctly.

The [read-only application recipient](../../../../apps/client/composition/site-discovery.ts)
reopens the exact original carrier and independently rechecks the proposal.
It does not install a Worker operation, add a menu, or enable autonomous
publication via flight. Existing frontage construction still rejects
these plots even if supplied a finite zone: the prospective road does not
supply an authenticated signed outlet.

### Explicit edge and footprint hold (opt-in, not built)

New reviewed holds require the centered `regionhold` 2.0 edition.
A physical station is centered at `(i + 0.5 - size/2) × pitch`; its
cell boundaries omit the half station. The [metric chart](../metric-chart.ts)
keeps the survey origin in exact signed millimetres and adds it before
converting addressed station bounds to metres. It never rewrites the
page-local vertex buffer or copies the camera origin. A non-millimetre
pitch, half-millimetre centered cell edge, or nonidentity carrier pose
is unsupported, not vacant. There is no rounding or expansion into the
neighbor's reservation.

The legacy 1.0 chart recorded zero-origin logical intervals under
the Site frame name, before the centered world transform was checked.
For 25 stations at 4.125 m pitch these bounds differ from the physical
chart by 51.5625 m on **each** axis. The original lock, ordered batch,
receipt and rectangles retain their exact bytes and exclusion effect.
The current application refuses all new issuance on that edition.
Old data is not a basis for `Reservation.Use`; a future migration must
be explicitly reviewed under the corrected physical scope and cannot
silently relocate or release old claims.

An embedding host can opt into the [reviewed hold](../../../../apps/client/composition/settlement-hold.ts)
on an exact, matching installation. The policy and previously checked
alternative are reverified against the unchanged retained carrier, and
the explicit host review hash fences the ordinary `World.Generate` CAS. The new
logical edge ID is independent of incoming direction, attempts and
work budgets. World, seed, frame and partition identify the logical edge;
catalog, reviewed bounds, caps, native stock and source are pinned in its
immutable witness. Policy, preview or camera motion alone cannot write.

The [shared receiver](../../../../apps/client/composition/regional-reservations.ts)
reserves the actual measured union of road shoulders and entire lot/apron
cells with one all-or-nothing event batch. It coalesces adjacent
millimetre-aligned cells without claiming intervening gaps. The World
must expose one verified terrain carrier and its complete frame-wide
inventory under the existing 100-entry read cap. A missing history or
over-cap inventory is `IncompleteContext`, never evidence of vacancy.
Independent overlapping exact rectangles refuse the entire assignment;
a refused one-shot review terminates with a command receipt and no World
delta, leaving checkpoints available.

The [cold regression](../../../../tests/integration/settlement/site-regional-hold.test.ts)
holds two checked lots and their 76-station road/lot footprint in the
24-station, 4.125 m survey with a −49.5 m chart origin on each axis.
Both neighbour orders finalize the same batch once and reopen exactly
the same hold from the actual World log. Two real signed pages, x < −4,000 km
and z > 4,000 km, replay in opposite order with identical mesh bytes.
Their indexed ground vertices and optical queries agree with the
centered cell bounds, not the old chart. Native Havok reports the
same local support within 0.23 mm vertically. No distant coordinates
enter the Float32 mesh or physics body. An independently
held 0.125 × 0.125 m dry rectangle blocks the whole claim; 100 unrelated
live holds plus the terrain carrier exceed the current frame inventory
and leave the proposed edge unclaimed. The existing carrier and signed
terrain stay unchanged. No road or building entity, mesh, physical port,
route or chunk is published; the resulting status is `ReservedNotBuilt`.
There is no public hold release or conversion to physical infrastructure
yet. Standard generation and player exploration do not activate this
vocabulary or give the camera any writer rights.

The World now exposes a generic [exact reservation-use link](../../../../packages/world/README.md#planar-reservations)
from an existing claim to an independently verified same-batch physical
asset, tested on already supported **local** Routes geometry. It is not
connected to this far settlement hold. The detached bearing still has
no built/authenticated approach port. There is now a separate opted-in
[held far access recipient](../../../../apps/client/composition/transport/README.md#opt-in-to-one-held-dry-far-approach)
at an existing authorized pavement outlet. It proves and uses its own
explicit centered hold, not the sparse scout's separate road and lot
hold: dry grade/collars, retained signed stock and true occupancy are
rechecked through publication. An existing signed road does not confer
that authority on unpainted land.

The following **proposed** admission and physical publication contract
is still needed for an installed feature. Neither the trial nor the
optional hold expands signed read authority.

- Normalize director intent through the existing typed constraint admission.
  Select a capability and an explicit framed scope, not a road mode or concrete
  pack. Keep three cases distinct: preserve exact authored and committed
  boundaries; permit discovery and bounded placement inside a matched region;
  or explicitly forbid new placement. Missing policy does not open discovery,
  and missing observations do not prove a prohibition, vacancy or exhausted
  feasibility. A holiday village, drainage route, habitat or cave entrance
  could use the same eligibility contract. Scoped permissions can only narrow
  those issued by the writer. Honor exact pins and exclusions first, and
  diagnose conflicting hard requirements rather than quietly weakening them.
- Bind opt-in permission to an admitted intent and immutable World/seed,
  frame, exact catalog lock, partition and policy version. Use a stable signed
  coarse cell coordinate for local choice, never the order of reads or the
  camera pose. Limit region and dependency probes and the number of provisional
  features; only inspect the requested region plus a finite edge/obstacle
  halo. A fresh survey must not infer arbitrary additional regions from
  existing frontage. An old archive either reopens the original policy or
  receives an explicitly admitted change through its writer.
- Give each shared edge a canonical lower region, normal axis and stable
  feature/slot identity. Both incident regions consume the same ordered profile,
  not separate random samples. The existing
  [face snapshot](../../../../packages/generation/spatial/surface-boundary.ts)
  separates logical identity from versioned sample content; it is a model for
  the shared-edge contract, not an authorization token. Preserve authored
  edges and reserve each new crossing before depending on it. A regional
  reader must independently check exact edge membership, actual visible and
  contact geometry, and both banks where required. A missing or conflicting
  neighbour or an exhausted cap is scoped unknown unless a sufficient proof
  shows infeasibility. Never invent a connection or retire the active cover.
- Keep candidate planning, durable commitment and residency separate. A worker
  proposes in bounded scratch. Rechecking policy/caps, occupancy, dependencies
  and whole-World revision belongs to the existing F11 writer; only its
  accepted events store the sparse regional recipe and shared reservations.
  The renderer can request exact committed detail, not create new authority.
  Replaying a pinned source must not rerun policy search or materialize the
  intervening map. Camera motion and cache hits are not consent to publish.

The next positive gate is one new eligible feature across an unpainted shared
edge with an explicitly issued policy, its neighbouring forbidden or absent
scope control, and two independent read orders after cold replay. Check
measured contact and independent asset membership, one atomic publication,
constant detailed-page work as the offset grows, and no visibility or
durable changes after a stale or refused attempt. A supported terminal
or a permission to try is not proof of a supported feature.

## World binding and replay

The regional edition is additive. Only a host which explicitly installs
`regionalSitePack` may authorize these new premises. A matching symbol name,
catalog lock alone, renderer request, or large survey rectangle is not a grant.
An ordinary survey still has **no** outside stock. This operation neither
creates additional role bindings nor repeats the contents of the old square.

Use `SiteSketch.frontages` with `siteDraft`, or the equivalent hard predicates
`regional:survey`, `regional:frontage`, `regional:levels`, `regional:palette`.
The example below describes the area on the west side of a site, in **signed,
half-open station coordinates**. It needs a continuing road on that side, not
a particular road ID or street preset.

```ts
const frontages = [
  {
    id: "west",
    min: [-64, -8],
    end: [-2, 15],
    type: "site:Shelter",
    count: [2, 4],
    floors: [2, 3],
  },
];
```

The operation leaves the original square at `[0, size)²`; only local land is
charged for local population density. Volumes in the public command use metres
at the original pitch, Y from -64 to 256. The scope must be the tight envelope
of the square and all the supplied volumes. Gaps between them are **not**
eligible placement areas. Every new lot, entrance and its cut/fill apron must
fit wholly inside its zone and clear the old boundary halo. Intersecting zones,
unsupported retention amendments, missing roads, materialized foreign claims,
incompatible placements and outstanding reservations fail before publication.
The first edition is deliberately exclusive to one otherwise empty frame.
The lower-level planner also accepts independent station-box exclusions.
For both signed edges, [grant binding](binding.ts) checks the same projected
metres as the command envelope. Flooring a rounded station quotient can drop
an exactly fitting strip. [Jurisdiction tests](../../../../tests/integration/settlement/site-jurisdiction.test.ts)
exercise the exact endpoint, one station either side and a single pitch ULP
beyond it, including cold receipts and worker revalidation.

The shared worker proposes terrain and all new lots as a single result. The
writer measures every actual supplier at both detail levels, checks overall
type limits including retained placements, and verifies the construction
again at publication and cold recovery. The surface recipe keeps the exact
accepted `plan.districts` beside, **not inside**, `plan.placed`. A lot key
is derived from district ID, signed dry street station and entrance direction;
it never uses a worker, block residency order or array index. No search is
replayed on restore. See [gateway proofs](../../../../tests/integration/settlement/site-regional.test.ts).

The [signed owner index](materialization.ts) is a detached, immutable page lookup with canonical owner order. The existing packet decoder reads this same lookup, not another address map reconstructed from a worker result. Its fixed-width legacy envelope still accepts zero or one owner; the singleton reader and packet decoder explicitly reject a larger owner set. The [density witness](../../../../tests/integration/settlement/site-dense-page-owners.test.ts) compares two separately valid, disjoint native houses on one page without publishing that combination. It checks both visual and Havok ownership simultaneously in a detached comparison, and preserves measured bytes and index fingerprints of the existing one-owner packet. The Standard author/replay and historical readers still enforce one foundation owner per page.

An [optional exact reader edition](../../../../apps/client/composition/site/dense-page.edition.ts) now recognizes up to two independently fitted owners on one signed page. Their near stock shares the former 1.5 MiB stock allowance, and their complete names, indexed part streams and bounds are checked again by the host receiving the actual worker reply. A second owner reserves 1,152 bytes for its header within the same 5 MiB shared transfer and 3 MiB per-page limit. The legacy 4,096-byte singleton packet and stock stream are unchanged. A three-owner page, copied installation and swapped part attribution all refuse. The existing regional renderer can bind such a page from an explicitly issued dense source: identical owner order is required for all contacts, every visible owner is independently ray-checked, and the combined draw, both native inputs and the digest share one 3 MiB page. An incomplete second owner never withdraws the previous frame. This exact reader edition is still not a writer or a Player choice.

### Physically checked storey intervals

A signed district's floor interval says which storeys the director allows,
not that every storey of every installed provider fits every surveyed lot.
The original seeded draw is tried first and a complete original solution is
unchanged. If a required layout fails after a real stock check refuses a
draw, the existing bounded search may inspect other permitted heights of
that exact choice. Each additional native check spends the same attempt's
remaining budget. The provider, style, plot and road datum stay fixed: no
alternate height is available for an exact pin.

[The combined Worker test](../../../../tests/integration/player/p20-district-floor-retry.test.ts)
keeps relief, a measured street and furnished Levels in the same World. A
wider third-storey hoist breaks the signed apron, but the native two-storey
alternative fits the original lot. The exact three-storey request writes no
partial batch. Cold readback verifies the retained recipe and doesn't rerun
the height search.

### Independently pinned authoring

The separate `denseauthor` edition uses the ordinary World.Generate layout capability, existing signed frontage vocabulary and exact current-revision F11 commit. The [Dense signed districts tool](../../../../apps/client/player/README.md#author-a-dense-signed-district) explicitly selects it inside the existing Composer. It neither changes the active Standard lock nor makes the earlier `densepages` lock writable. During district search, every selected offer reserves part of the same two-owner/1.5 MiB stock allowance and locks its actual apron. Backtracking refunds only occupancy, never consumed probe work. When a whole candidate exceeds the resident budget, the same search can try a cheaper compatible provider; unknown or exhausted work never becomes an admitted lot.

The [independent audit](dense-proof.ts) regenerates each affected indexed page (including any neighbouring page in an affected mesher halo) one at a time with the ordinary worker's single-page share. It reads solid material/range membership, finite coordinates, road arms and an elevated solid face for every expected owner. The actual render packet, the combined attributed native input bytes, and the display key must fit the same 3 MiB reservation. The host repeats this audit under a delivery-wide work budget; an operation-supplied successful result is not sufficient to publish. Real contact cooking, native rays, and optical picks are still confirmed by the resident viewer, not asserted by a face count. The new pin covers ordinary signed lots; layered roads, routed approaches, avenues and signed springs are not implied.

The [authoring evidence](../../../../tests/integration/settlement/site-dense-page-owners.test.ts) commits two unpinned Buildings homes into one checked page, recovers the journal, independently executes the actual Worker, and evicts/re-enters both rendered and Havok owners without changing the retained seam. Their page uses 746,508 bytes of transport, 229,056 bytes of native input and a 128-byte key, totalling 975,692 bytes. A separate two-owner control fits its 2,918,772-byte draw packet but totals 3,147,536 bytes once native input and the key are counted, exceeding 3,145,728. Both owners fit separately. The hard request and inflated Worker proposal stay unpublished; a compatible lighter canopy can fill the same demand. No GPU, mobile throughput or general metropolis completeness is inferred from this local evidence.

The [mixed woodland corridor](../../../../tests/integration/player/dense-city-corridor.test.ts) checks scale under those same limits. An independent Composer/World attempt previously ran out of verification work while reading untouched non-solid triangles a second time. Bounded emission now certifies finite positional extrema, and indexed readback charges stock and actual solid contacts. Full render positions and foliage still enter the packet bytes. The held-out request builds two houses, five shops and five apartment blocks across eleven consecutive owned pages. All 32 affected pages survive cold transfer, including neighbouring ground: the largest full page is 1,656,168 bytes. The 135,168 fixed construction credits plus 107,128 independently read faces fit the 300,000-work cap; counting all 244,491 emitted triangles again would not. These are measured desktop test inputs, not a rendering benchmark or a physical mobile claim.

### Mixed uses in one signed box

The separate [mixed-frontage zoning edition](../../../../apps/client/composition/site/dense-page.edition.ts)
keeps the existing dense page writer and caps. Under **Mixed-use signed blocks**,
give several signed frontage groups independent keys, supply types and counts
but the same exact half-open outside rectangle. The whole box is a search domain,
not a map of building positions, and positive clauses can share it without
partitioning the street into artificially separated residential and commercial
bands. Touching boxes still work; partial intersections and local-survey
overlaps still refuse. Neither the original regional grammar nor Dense signed
districts acquires the new interpretation.

The existing [parcel search](index.ts) consumes global pad and page reservations
across groups. One owner is assigned to one count, even if it serves two of the
requested use types. Every repeated box is charged again against the original
16,384-station work allowance and all groups share the original 48-owner ceiling.
The writer and independent reader check the same dry frontage and actual recipe,
including solid page input. A missing street or an unmet hard minimum still
produces no partial publication. No new or layered road is inferred.

The [mixed-use World case](../../../../tests/integration/player/mixed-frontage.test.ts)
proves that a formerly rejected same-box request can keep the earlier survey
and independently bind two dwellings and two shops. Under the new grammar the
old disjoint witness can also be cold-read with identical render buffers and
native contact input bytes. On this 6 m pitch fixture, the four owners occupy
three pages. The largest uses 1,312,516 bytes of draw transfer, native
geometry and display key together. No handset or frame-rate measurement is
implied. A repeated physical owner at the same pad, partially
overlapping domains and an undersized district refuse. This is one bounded
mixed-use block, not automatic city density selection, live mixed zoning,
traffic, or a full metropolis.

## Optional finite confluence on signed land

Install [tributarySitePack](../../specialists/site/tributary.ts) alongside
`foothillSitePack` and `regionalSitePack`. The host identifies an admitted
river, a left/right/either bank looking downstream, the enclosing metric
half-width and outward depth (`extentM`), minimum transverse penetration from
the junction (`reachM`), absolute spring height in millimetres, maximum rise
per metre in permille and a sparse list of reserved half-open station boxes.
No operation gives a caller a water callback, a winning turn or a set of new
height samples. These values enter the catalog hash. Both the unchanged pin
and the matching local provider must be present on recovery.

A successful new World stores only the catalog, the parent port identifier
and <=48 ordered stations. The receiving channel is the _first end_ of the
named ordered river, not a nearby wet pixel. Preserve the original inlet and
its continuing height; cell one is a level lateral lip. The spring must be
higher with enough relief for freeboard. There is no reservoir simulation,
rain, discharge, downhill continuation of every possible valley or adaptive
change to a previously seen survey.

- [Proposal](tributary-search.ts) scores candidate confluences on straight
  reaches from depth eight and searches two Manhattan directions per
  permitted side. Each shell keeps the cheapest prefix per lattice node;
  the path is monotone in those coordinates. The first two spans are
  transverse to avoid contact with another wet row. The finite search
  horizon is <=48 stations in either axis and the bank stays inside the
  strip where the older signed surface has no corner half-step. A missing
  route within this family is a classified refusal, not global impossibility.
- [Readback](tributary-reading.ts) obtains the original signed field and
  reservations from the independently issued kit. It checks the named
  junction, all intermediate cells and diagonal neighbours, slope, absolute
  head, reach and dry freeboard without calling the scorer. The original
  inlet, both parent arms, retained apron and legacy page format do not
  change. Three dry transition rings use competing, not additive, uplift.
  The proposal and receiver have separate 240,000 / 80,000 probe ceilings.
- [Signed geometry](../../builders/site/tributary-support.ts) requires
  contiguous upward-facing indexed edges along both sides of every section
  and both incident parent spans. At a page split each page proves exactly
  its own side, including its positive halo. A missing wet mesh and a real
  non-solid channel both give an empty contact ray: neither a native miss
  nor correct station vertices alone establish that the lip is present.

This grant is for a fresh survey without signed districts, exterior roads
derived by a second solver or retained occupants. It is neither a bundled
picker nor a persisted upgrade. See [World/authority controls](../../../../tests/integration/settlement/site-tributary.test.ts)
and [transferred block / Havok probes](../../../../tests/integration/settlement/site-tributary-native.test.ts).

## Dry approach derivation

The optional host installation
`installSiteProviders([regionalSitePack, feederSitePack])` needs no new
Director terms. A district can be requested together with ordinary local
circulation, including a connection between two roles without any painted road.
The policy cannot grant land, promote a copied provider, or revise a committed
survey. It does not change an already feasible assignment.

Only a fresh, authorized survey which lacks a dry street in a requested band
can try the [bounded search](feeders.ts). A wave grows from an existing dry
interior network across unoccupied stations at their measured elevations.
Positive cover, wet ground, road bans, reservations, unsupported grades and
new bridge bearings are not candidates. The planner intersects compatible
transverse bands and derives independent exits for disjoint bands even on
the same side. Both editions search at most four arms, eight complete layouts
and 120,000 approach-work units. The older feeder edition does not overlap
new road cells. Current Standard also links the independently pinned
`feederBranchesSitePack`: two arms may follow their common predecessor
prefix before choosing different exits. Every path still spends work
independently. Neither a copied installation nor a stored older catalog gets
that authority. If the nominal intersection has no reachable legal mouth, the
same survey wave can split that group by its retained reachable stations,
without changing any original district's parcel geometry. The
[ordinary mixed-city proof](../../../../tests/integration/player/metro-mouth-refinement.test.ts)
uses four exits for all eight required lots across three directions, while a
still-usable shared mouth keeps byte-identical earlier results. An individually
blocked band or a required fifth arm refuses. A reachable shared mouth
can also fail the real parcel pass. If all primary choices finish and the
parcel pass reports `NoFrontage` with a shortage of eligible foundation pages
for a member, the same wave may separate that member while its peers keep
their common band. These alternatives share the leftover layout, approach
and advisory limits. Different partitions that choose the same mouths do
not consume another parcel trial. The [measured district proof](../../../../tests/integration/player/metro-measured-mouths.test.ts)
checks two such choices with different suppliers and bearings, an unchanged
useful one-mouth result, and an open common mouth whose unavailable
alternatives leave the World untouched. Hints only rank routes and cannot
trigger this refinement. Missing circulation and exhausted searches remain
unresolved. No failed branch publishes any new street station or exterior plot.

On the host, during cold recovery and before signed materialization, the
[independent readback](feeder-proof.ts) measures the actual walk and requires
each arm to serve a legal plot. Removing the added road flags must leave the
original circulation and every unrelated port valid. Shared paths must
agree on each overlapping station's unique predecessor and start on retained
pavement. Cycles, mid-trunk roots and reconvergence through a second path
fail; the union of all new stations is cleared for verification. A hanging
spur is not a valid source. The receiver does not rerun the proposal search
or trust a list of route labels. [Branched city proofs](../../../../tests/integration/player/metro-branch-network.test.ts)
send actual Builder and Vehicles stock through two derived axes past one
legal opening. They preserve a former exact Standard draft, plan and
checkpoint and refuse a sealed opening with no write. This proves bounded
connected dry roads, not arbitrary city meshes or new routing predicates. [World tests](../../../../tests/integration/settlement/site-regional.test.ts)
exercise omitted bearings, blocked rims, order independence, old editions,
authority loss and hostile shortened recipes. [Same-side bands](../../../../tests/integration/settlement/site-feeder-bands.test.ts)
verify separate approaches, signed plot frontage, reversed order and cold
readback on two axes. A blocked hard band and a fifth arm publish nothing.

When the expedition opens, the [indexed path proof](../../builders/site/feeder-support.ts)
checks near opaque surfaces and the decoded physical index buffer separately.
It requires the full sloping shoulders, both triangles of every hub and the
original and exterior approaches, regardless of face order or choice of
diagonal. It buckets triangles by station once per admitted source, never on
the flight loop. A damaged old shoulder cannot borrow an intact doorway or
the earth beneath a road. This source check precedes native cooking and is
not by itself proof that the physics backend can traverse every join.

For derived approaches the [native frame](../../../../apps/client/rendering/site/frontier-basis.ts)
expresses each block centre as integral metres and a signed residual. Only
the residual is applied to a private copy of its contacts before cooking.
Unchanged owner IDs and indexed faces survive a rebase. The display keeps the
original vertices, translates with the same frame, and compensates its eye,
shadow footprint and picker together. The host probes both physical owners
and the shared cut after binding. The tie on the cut may belong to either
immediate neighbour, never to an arbitrary overlapping body.

At 3.8 m pitch, independent cooks used to expose the lower ground between
stations 23 and 24 even though both original panels were correct. A walker
became blocked after 351 legal ticks. [Cold trips](../../../../tests/integration/settlement/site-regional-interlock.test.ts)
now follow the inferred local approach through the signed street to a measured
closed door and back. The [remote rebase checks](../../../../tests/integration/settlement/feeder-walk.ts)
keep the same two physics shapes across three windows at signed 1,100,000
stations, using both 3.8 m and 4.3 m pitches. These are scoped native checks,
not a claim that old non-feeder editions changed or that interiors are open.

## Signed materialization

The public [frontier](../../frontier.ts) needs the original stock registry
**and** the matching independent installation for signed recipes. A verified
sparse pad field is overlaid only after checking the unmodified terrain.
Every block samples the same apron; foundation geometry belongs only to its
signed home block. The street-side half-arm instead belongs to the dry
frontage hub, including when the lot lies across a block boundary.

The native cook streams the new owner's expected indexed corners and labels
against the authorized recipe. It checks both full road panels and cooks
each signed structure with a distinct body ID. A graded floor may tie the
earth at exactly the same elevation. The in-coverage body probe therefore
uses a face strictly above that tie, rather than treating a successful soil
hit as a house. Lack of an unambiguous elevated contact blocks this window,
not the legal zoning of a flush object. Readiness does not imply an open
door, a navigable interior or a new simulation actor. [Worker and Havok
tests](../../../../tests/integration/settlement/site-regional-packet.test.ts)
exercise independent replay on disjoint near and distant windows.

## Optional transverse street planning

The [network planner](avenues.ts) accepts the same signed service, count and
storey constraints as the ordinary planner. It adds no coordinates to the
author input. An independent host must grant `network: avenueVersion` **in
addition to** the original placement grant. This is a pure, dry, single-level
planning API. A planner result does not itself authorize publication, motion,
new bridges or new native support.

The decision to add a street is intentionally conservative. For every original
dry frontage we count even _impossible_ foundation centres one to three
stations away, using the maximum permitted odd depth and one plot per detail
block. The number of distinct candidate blocks is an upper bound on the old
capacity. Only a hard minimum **above** that bound permits construction. A
normal feasible allocation retains its existing search and IDs. An unresolved
style or stock choice alone does not authorize a road.

[Search](avenue-search.ts) scans only that signed area. It picks candidate
sites away from the existing lane, with a margin for construction, then runs
two shortest-path waves on the permitted dry graph. The second wave avoids
the first arm and its incident edges, except at their common root. It must
reach a different junction on the original road. Thus a loop can enter a
second signed axis, bend around a reservation and return without modifying
any original road or river station. Gaps between regions receive no new
reservations. The search is bounded and intentionally incomplete: one new
street, at most 256 stations including both junctions, at most eight route
proposals and 360,000 chart/search work units. The existing independent
parcel, footprint and surface budgets still apply to each proposal.

[Readback](avenue-reading.ts) checks a continuous segment of the original
route between the junctions. Each new station must have precisely two road
neighbours. The eight incident soil samples and each new centre must all be
dry, outside the original halo, inside the same licensed area, free of vetoes
and within the smaller of 3 m or 0.8 pitch of the old road grade. Only the
road is graded; adjacent shoulder cover is cleared. All receivers are
remeasured and at least one must face the new `avenue:<zone>`. The test
builds from the original boundary again rather than accepting the new road
as evidence of its own need.

Run `npm exec -- vitest run tests/integration/settlement/site-avenue.test.ts`.
The [controls](../../../../tests/integration/settlement/site-avenue.test.ts)
cover both signs and bearings, a remote grant with a million-station gap,
a real through-river on each side of the dry road, changed exclusion and
alternate route, missing arms and owner/depth tampering. The ordinary
provider set does not opt into this licence.

### Host-scoped street authority

A new World may explicitly link
`installSiteProviders([regionalSitePack, avenueSitePack])`. Both are
required: permission to assign premises is not permission to lay roads.
The normal installation and earlier saves do not acquire this permission.
No new Director parameter is needed. A licensed count of abstract
`site:Shelter` premises can itself expose a shortage on the existing road.

The [binding](binding.ts) accepts a fresh local assignment only. A successful
assignment carries its ordered `plan.avenue` beside the new district plots,
never as edits to closed-survey tiles. The [reader](materialization.ts)
remeasures the network against the **original** ungroomed field before
applying parcel grades. A different permitted rectangle, missing arm,
spurious local feeder, or an inherited plan cannot commission a road.
See the [cold World and worker controls](../../../../tests/integration/assets/site-avenue.test.ts).
This is an explicit provider contract, not a public edition or a certificate
of signed street collision coverage.

## Optional connection proof

The [joint planner](connection-search.ts) takes an untouched fresh survey, not
a previously inhabited World. The trusted host must separately install
`regionalSitePack`, `feederSitePack`, `avenueSitePack` and `connectorSitePack`
and grant both `avenueVersion` and `connectorVersion`. No flag in author data
can commission a connection. Existing editions still reject a combined delta.

One district must have no road at all. The planner takes a legal dry approach
from existing interior circulation and checks the resulting dry street
capacity **before** attempting a second axis. The count must exceed even
the optimistic bound for this bearing. It tries at most eight local paths
under 120,000 approach work units and calls the existing bounded avenue
search at most once. This is not an infeasibility proof about other bearings.

The [independent reader](connection-reading.ts) applies only the ordered road
flags to the original tiles and rechecks their grades, the untouched old
ports, the full connecting band and the two stationary junctions. A hole in
the intervening grant refuses the whole extension; bounding the entire lane
envelope conservatively avoids scanning a distant gap. Each of the new
street and its parent must directly serve a verified premise. See the
[tests](../../../../tests/integration/settlement/site-connector.test.ts).
The [inverse](connection-recovery.ts) separately receives only the projected
plan, ordinary fresh request and trusted stock. Paving clears vegetation
and rock. A packet cannot supply their prior values, even for one station.
The reader remeasures bodies, projecting stock and entrances, then tests
**every** admissible V1 field word against unchanged cover. Graded heights
and constrained patches are not evidence of a trial. Even two indistinguishable
variants must agree exactly on all erased channels. With no match, a different
possible prior surface or exceptional terrain shaping, admission fails.
The independent original supplied by the host must match the reconstructed
survey at canonical byte equality. The inverse alone gives no authority.

The work ceiling is one bounded footprint pass and six passes over at
most 48² cells (13,824 cover samples). Only two local tile vectors are
needed. No spatial solver or retained-world mutation is part of inversion.
Only an installation with all four original providers can commission a
connector in a **fresh** World. The [binding](binding.ts) intersects its own
jurisdiction with the exact local and exterior request envelope. It attempts
one missing bearing before pricing a route on a nonexistent street. If a
single arm suffices, the two-axis licence is not exercised. A failed search
does not restart with a fresh quota. Earlier installations keep their old
single-purpose behavior.

On checkpoint recovery the [reader](connection-reading.ts) reconstructs an
unmodified survey before inspecting the district. It rechecks the ordered
delta and compares the complete projected layout to the stored layout,
not just the number of roads. An unresolved delivery blocks checkpointing
until its identity is resolved. See the [cold and retry
tests](../../../../tests/integration/settlement/site-connector-world.test.ts).
An embedding host may also [install both readers](../../../../apps/client/compute/site/README.md)
for compute transfers. A weak [identity check](connection-identity.ts)
recognizes the original locally installed implementation, with an explicit
matching catalog at each endpoint. A shallow copy, digest, metadata flag
or plan alone does not qualify. This remains opt-in, not a bundled worker
deployment, a public edition or a certificate of native traversal.

[Paired projection](materialization.ts) takes one owned snapshot of both
inputs under the same 1 MiB canonical limit before verifying the connection.
All subsequent readers must use this field and its exact `field.plan`;
another plan with identical bytes is not a handoff. Only the paired
edition takes this snapshot. It freezes owned port and station data, not
the application's input, and remembers the independently verified field
by weak identity for the life of the resident.

At the mouth, [indexed support](../../builders/site/feeder-support.ts)
adds the junction to existing feeder obligations. The previous station
still owes a complete **inward** lane at the same time as the outward
one. The hub, either neighbour's half, and the soil beneath the pavement
cannot stand in for that lane. The [two-axis checks](../../../../tests/integration/assets/site-connector-support.test.ts)
exercise both streams separately. Preparing a native shape does not
activate a body or move an actor.

## Block streets (blockstreet 1.0.0)

The [independently installed writer](../../specialists/site/regional.ts) accepts
the ordinary `regional:frontage` calls. Assigning multiple service claims to the
**same exact outside box** shares the opportunity for access, never an owner.
The original counts, per-use palettes, heights and type limits still apply.
For example, give a dry retained road a western outlet, then ask for 11–13
`built:MultiFamily` and 4–6 `built:Shop` premises in the same signed volume.
No plot positions or new street lines are required. Smaller demands that
fit the existing frontage do not require block streets.

The [writer](block-search.ts) first tests whether even the optimistic
single-owner capacity of the old lanes falls short. It can try a block
network on an original arterial or a verified new dry feeder. Signed line
spacing is derived from pitch, a nominal 54 m neighbourhood depth and
seeded global station addresses. A receipt stores only the original outlet,
the representative service ID and two ordered sets of signed positions.
The [reader](block-streets.ts) independently follows the curved public
arterial through the entire box, closes the collectors through at least two
cross streets, and checks dry cuts, fills and a full one-station shoulder.
It requires an actual new entrance on each grid. No geometry, elevations
or authorization flags from the writer can stand in for the local proof.

Use the verified field's own snapshot for streaming. Each road uses the
same indexed hubs, half-arms and approach checks as the surveyed roads.
For these block layouts only, signed stock uses the provider's native final
exterior tier even on an otherwise near terrain page. Placement, provider
verification, owner stream comparison and solid input now all measure that
same tier. The local survey, earlier catalog editions and original one-owner
wire format remain unchanged. This is not an interior or interchange builder.

Limits per request: 16 declarations, 16,384 charged station visits across
their bounds (shared scopes each pay), 48 new premises, one per 8×8 signed
page, at most 2,048 new street stations total and 64 lines per axis per
grid. The 1.5 MiB stock allowance per page, 300,000 measured face checks
per solve and independent verification cap are unchanged. Unsupported
grades, conflicting hard pins, unavailable service types, blocked crossings
and exhausted budgets may still refuse the entire assignment.

The [Standard gateway tests](../../../../tests/integration/settlement/site-block-streets.test.ts)
exercise cold replay, actual native stock and road contact streams, forged
authorities, endpoints outside the grant, a transposed different architectural
period and repeatable reads a million stations away from the retained site.

### Bounded urban directory

The optional `urbanblocks` edition depends on the exact `blockstreet`
implementation above. It permits **128** signed addresses in aggregate,
still at most **48 per service declaration**, with no increase in surveyed
area, road length, face work, per-page ownership or mesh residency. It
does not replace or relax the dense multipremise reader. Removing the
extension restores the 48-address ceiling and original variation draws.

In urban grids, providers explicitly promising a rigid exterior may draw
one of ten repeatable native variants **per form, dimensions, architectural
finish and storey count**. The planner charges the initial indexed verification
once for identical, grade-matched draws in an attempt; the independent
validator repopulates its own measurements. Only successful measurements
qualify. The cache holds sizes, not geometry. All addresses still pay
their own ground reservation, page bytes, approach, support and physical
checks. Live pages rebuild and verify their own indexed, attributed streams.

The four-district Standard test commits 110 addresses in one request, then
walks **every** occupied page and checks its packet, solid contact input and
display keys together against the existing 3 MiB limit. It is a bounded
directory and reconstruction test, not a claim that all of those pages fit
on screen at once or that every site admits 110 premises.

### Pressure-aware street planning

The `parcelinfill` planning extension is separate from both earlier
editions. It neither grants additional land nor enlarges a page. The
[pressure calculation](infill.ts) reads each service's smallest eligible
metric reservation at the actual pitch, including the exclusive grading
apron. If the hard counts together would reserve a third of the same box
or more, the existing three street trials can try both edges of the signed
page lattice before the usual metre-based chart. Among valid offers it
penalizes aprons spilling into a neighbour, without prohibiting them.
Lower-pressure and prior installations keep the previous search.

The `pressures` Standard integration witness uses four 48 × 48 declarations
at 5.6 m pitch. It requests apartments and offices, not provider slot
coordinates. On seed 11902 the resulting 112 addresses reserve 30.38% of
all stations for their graded foundations and 59.55% including exclusive
aprons. Those figures are **not** building coverage. Projecting one winding
of the actual indexed non-roof floor plates gives 38,566 m² at grade
(13.34% gross coverage) and 151,271 m² across storeys (0.523 gross floor
plate ratio). The denominator includes roads and every unbuilt station.
These are mid-rise blocks, not a dense downtown performance claim.

### Signed pedestrian street sections

`streetsections` is an optional construction edition above `parcelinfill`.
It does not reinterpret an older grant. An accepted block street and its
commissioned bounds, not a material tag, authorize the section. Dirt tracks,
wet crossings, grade transitions, undersized pitches and the same artery
beyond the commissioned bounds retain their previous construction.

At the 5.6 m pitch of the pressure witness, a straight street consists of
a 2.7664 m dark stone path, a 0.12 m flush stone edge and a 1.2968 m
footway on each side. These are **pedestrian** surfaces, not motor lanes.
The [section builder](../../builders/site/street-section.ts) fills the exact
complement of the hub and outgoing arms. An arm toward an actual threshold
replaces one side strip, never adding a coplanar layer. The building still
measures the first-storey door on its native mesh, not a façade centre
guessed from its bounding box. The signed street and building can be
constructed on different pages.

The [focused integration test](../../../../tests/integration/settlement/site-block-streets.test.ts)
runs ordinary generation and cold recovery. Its [independent inspection](../../../../tests/integration/settlement/street-section.ts)
measures the actual indexed strips, doorway and street endpoints. Relabelling
an edge, lifting a contact corner alone or tearing the owner apron must fail.
These dimensions do not establish vehicle clearances, arbitrary yaw or
organic plots. The present feeder is a cardinal lattice.

![Native apartment doorway, dropped crossing and flush footways](street-door.jpg)

![Cardinal signed street network and surrounding mid-rise plots](street-neighbourhood.jpg)

Both captures use the normal Babylon Site renderer with 25 generated pages
centred at signed page (−6, 1), seed 11902. This is a bounded visual inspection
of the actual indexed geometry, not an all-pages streaming benchmark.

### Checked pedestrian bends

The independent `streetribbons` edition requires the previous signed section
constructor. It changes neither the route reservation nor the building recipe.
Only a station with two perpendicular full-width dry links, no entrance and
an authorized level section on each side can replace its square corner.
A junction, a door, a grade transition or an uncommissioned road retains the
original profile.

The [ribbon construction](../../builders/site/street-ribbon.ts) offsets five
straight tangents to an inscribed quarter turn. Its first and last edges are
parallel to the incoming and outgoing links, with an actual diagonal at the
centre. Six bands share exact local cuts; the inner corner uses triangles
rather than collapsed quads. The writer reads the existing station halo,
not the neighbouring page's presence, camera direction or display mesh.
The cook reader reconstructs the same obligations independently from the
issued field and decoded landings and requires exact upward coverage in
**both** indexed streams. No old hub is emitted under the new surface.

The [two-axis cut checks](../../../../tests/integration/settlement/street-bends.ts)
read the real cross-sections on opposite signed pages: the 7.5 m fixture
crosses Z at (−48, −9), and the mixed 6.4 m survey crosses X at (7, −34).
The latter joins back-to-back turns across the page boundary. Both inspect
the six shared bands, elevation, tangent continuity and diagonal, and reject
a 4 cm tear in either the visual mesh or just the independent cook input.
This rounds eligible pedestrian corners. It does **not** imply arbitrary
building yaw, free-form parcels, vehicular lanes or banking.

The same Babylon camera and signed road before and after the corner upgrade
make the geometry change visible. The curve is represented by five tangent
segments, not a long-radius spline.

![Right-angle pedestrian street before corner ribbons](street-bend-before.jpg)

![The same pedestrian street with continuous footway bends](street-bend-after.jpg)

### Signed metric building fronts

`streetfronts` requires the exact signed ribbon installation. The
[planner](street-chord.ts) samples up to nine consecutive cross-sections
of the commissioned dry arterial across the plot. Double stations count
at their midpoint. The normal to that measured chord is a candidate, not
a random rotation. Mixed zoning can share a road, but the wrong port,
an exclusion, water, a grade change or insufficient road clearance cannot
supply a new bearing.

- `item.turn` still orients the rectangular graded pad and its road lip.
  Without a metric receipt it also orients the native building.
- `frontNormal: [x, z]`, when present, is the actual building's outward
  **world XZ vector**, expressed as two integral half-station differences.
  Yaw is `atan2(x, z)` from +Z. The inspector shows the two directions
  separately. No local pinned role or authored facing is turned.

The [exterior projection](../../builders/site/oblique-front.ts) measures
the whole rigid native stock, not just its ground floor. A conservative
rotated envelope must fit the reserved pad. One level strip leaves the
native door along its measured normal. Only beyond the building envelope
can a second convex strip turn towards the cardinal road lip. The joint
must preserve pedestrian clearance and costs one extra quadrilateral
(256 reserved bytes) under the existing page and face budgets. On a failed
fit, the original legal cardinal pose remains. A reader independently
derives the candidate and fit; changing or removing an authorized normal
or adding an unearned one is a refusal, not a renderer preference.
Previously installed catalogs carry no metric rights.

The [indexed checks](../../../../tests/integration/settlement/street-fronts.ts)
use a cold Standard world at 7.25 m pitch. A 3 × 3 dwelling faces
`[-2, 12]` and a 5 × 5 shop faces `[-1, 16]`. The shop and public lip
are on different pages. Both joins are measured on the emitted mesh and
separate contact input. At 5.6 m pitch, turning another shop onto the real
`[5, 16]` chord would exceed its pad by 23 cm; that pose is rejected.
This is bounded metric orientation of rigid exteriors on surveyed approaches,
not arbitrary parcel polygons, new lanes or continuous vehicle routing.

### Opposed collector lanes

A district can require **two-way collectors** in the streets editor. The
same hard requirement is `frontages[].collectorLane` in a sketch and
`streetlanes:collector(groupId, metresPerLane)` in the director's request.
It applies to every longitudinal collector of that exact signed volume.
Different services sharing a volume may request the same width or leave
it open. Conflicts, missing public access, an impossible grade or a narrow
survey pitch refuse the district instead of silently drawing a footpath.
Omission preserves the pedestrian layout. The sealed `streetlanes` 1.0.0
installation requires `streetfronts`; a retained reader has no such right.

[Section admission](collector.ts) uses the Routes two-lane concrete
profile, its mineral and marking swatches and opposed road and sidewalk
ports. The site owns the terminal returns and cuts in that profile at
doors and transverse pedestrian openings. Each lane is 2.8–3.75 m wide,
including its half of the solid 12 cm centre inlay. Reserve at least
another 1.12 m per side: a flush 12 cm kerb and at least 1 m of clear
sidewalk. At 9 m pitch with `collectorLane: 3.25`, this gives a 6.50 m
carriageway with two 1.13 m sidewalks. The shared Site stone batch carries
the linear vertex finishes. There is no duplicate path under the road.

[Station panels](../../builders/site/collector.ts) retain indexed
`street.collector.<x>.<z>.*` identities for left and right lanes,
inlays, kerbs, walks and pedestrian landings. The cold reader recovers
these obligations from the authorized graph, not from neighbouring page
residency or mesh names. [Physical tests](../../../../tests/integration/settlement/street-lanes.ts)
measure actual cuts on both sides of page boundaries along both axes,
compare near and far surfaces, read the independent contact input and
reject shortened, recoloured or relabelled lanes. No station, triangle
or transfer budget is raised. The transverse streets and the original
approach stay pedestrian; this is not a vehicle interchange, a routing
graph for traffic or an installation of the vehicle pack.

### At-grade collector junctions

The optional `streetjunctions` 1.0.0 installation adds
`streetjunctions:transverse(groupId, metresPerLane)`. In a sketch use
`frontages[].transverseLane` or **Connect collectors with two-way cross
streets**. A group in the same exact district must also request the
longitudinal width. For example, two services can independently ask for
3.25 m lanes along the collector and 2.95 m across it. Neither width is
inferred from the other. The previous `streetlanes` reader cannot activate
a junction. Without this request cross streets remain pedestrian.

The [network reader](junction-network.ts) sends the actual signed
collector and interior cross-street intersections to Routes in district
coordinates. Each link is trimmed to the station boundary. Its road and
both sidewalks must match the expected socket, including orientation,
grade and width. The outermost collectors receive T junctions, interior
ones receive four-way junctions. End rows keep their original pedestrian
returns. The same [survey proof](block-streets.ts) rejects water, foreign
ports, unavailable clearance and earthworks over 3 m. One volume must
fit one Routes assembly: at least three rows and two columns, at most 96
nodes and 128 spans, each endpoint within 1,024 m of the local origin.
Nothing here authorizes overpasses, skew vehicle junctions or traffic.

The [junction writer](../../builders/site/motor-junction.ts) fills each
central box exactly once. Every open arm has a flush zebra crossing
between opposing sidewalks, with an eight-centimetre outer lip preserving
the lane and divider cuts at the page edge. The back of a T is a sidewalk
or a real door landing. The winding public footpath retains marked crossing
space; a footpath does not become an extra vehicle arm.

The [independent station sweep](../../../../tests/integration/settlement/street-junctions.ts)
checks indexed coverage without gaps or overlaps, compares each socket to
its actual neighbour and checks an unmodified terminal page including
native contact. Reversing the main axis, changing the seed and making
the transverse **wider** (3.35 m versus 3.05 m) still produces eight T
and eight four-way junctions. The two cold reads cover 52 cross-page
junction arms; the larger measured draw plus contact is 1,714,030 bytes.
The old grant cannot be replayed on high-relief terrain beyond the cut
limit. A legal collector with an oversize transverse is refused, not
narrowed. Reproduce with `vitest run tests/integration/settlement/site-block-streets.test.ts -t "motor junction"`.

### Subdividing urban lots without sharing foundations

`urbanpairs` 1.0.0 requires the exact signed junction installation. In
the editor choose **Allow two independent lots per page**, or specify
`frontages[].subdivide: true`. This compiles to
`urbanpairs:subdivide(groupId)`. It commissions a block street graph
and permits a second distinct address in the same 8×8 signed page.
Specify minimum counts separately. This is permission, not an instruction
to duplicate a model, reduce its dimensions or build on both sides of
every street. All service groups with **identical surveyed bounds** share
the permission. Adjacent volumes, other streets, old catalogs and
unrequested pages acquire no second address.

[Subdivision](urban-pairs.ts) moves alternate street candidates one
station, keeping room for opposing entrances. A pair of 3×3 foundations
needs ten consecutive stations including two exclusive 5×5 grading collars.
Both foundations must fit in one page; their dry shoulders may cross page
boundaries. Two 5×5 foundations cannot fit, even before checking the
collars. Four extremal edges per page give a linear-time _optimistic_
pairing test across differently sized and turned lots. The planner still
checks occupancy, terrain, public access, physical doors, storeys, style,
native stock and byte limits. Installing a compatible supplier changes the
eligible logical offers; no name, builder type or prefab position controls
the pairing algorithm.

The writer and verifier independently apply the [existing indexed page
audit](dense-proof.ts) to **every** affected page, including neighbours
that read a grading collar through their two-station construction halo.
A pair shares the original 1.5 MiB stock and 3 MiB transfer, contact and
display-key allowances. Each retains its own stable frontage ID, semantic
parts and native support. Ordered receipt IDs cannot vanish or exchange
positions; a legacy singular lookup on a paired page refuses the read.
The 300,000-unit cumulative audit still limits the amount of land that
can be subdivided in one operation. Exhausting it is not proof that a
different arrangement is impossible.

[Cold integration](../../../../tests/integration/settlement/street-pairs.ts)
uses independent Babylon/Havok shapes, not a geometry-size estimate. In
the same 24×28-station grant there are only nine possible owner pages.
At 6 m pitch, three houses plus nine apartments use 162 of 672 stations
for foundations (24.1%), 390 including the full collars (58.0%). The
actual indexed ground plates cover 2,544.88 m² (10.52% of the gross
24,192 m²), not the whole graded area. At 9 m, seven houses and five
apartments share eight owner pages, including a mixed pair. Six entrances
meet stations carrying motor lanes. The smallest projected separation
between a ground plate and the lanes at its own front is 8.06 m. Both
cases checked 20 affected pages each, with peaks of 1,182,386 and
1,509,400 bytes respectively. Removing the grant, swapping owners,
moving a valid address onto another collar and demanding ten large lots
in nine eligible pages all fail. This is a nonvisual placement policy;
stock providers still own render detail. This does not prove dense
high-rise coverage, vehicle dynamics, unlimited district growth or
mobile performance. Reproduce with
`vitest run tests/integration/settlement/site-block-streets.test.ts -t subdivision`.

### Polygon-bounded districts

With the separately installed `urbanrims` 1.0.0 capability, a frontage group
can specify an `outline` of 3–24 signed **station corners** inside its
`min`/`end` envelope. In **Street districts beyond the map**, enter pairs
such as `-46,-5; -21,-18; -3,-5; -3,27; -46,23` without repeating the first
point. The green patch shows the requested outline; it is not an assertion
that the planner can fit the requested buildings. The normal command uses
`urbanrims:boundary(groupId, regionShape)`. Its region uses the same metric
chart as the enclosing survey: a station `[i,j]` claims the square from
`[i,j]` to `[i+1,j+1]`, scaled by the pitch. A district may face either
axis, start at a negative address and have concave notches. The full
envelope is still charged for each service; this does not invent new land
rights or permit overlapping surveys.

All uses sharing exact bounds inherit the same boundary. Two explicit
outlines must agree up to cyclic rotation and reversed winding. There
is no centre-point tolerance: [land admission](urban-rim.ts) checks
the entire dry footprint and its apron, including across page seams.
An edge in the open rectangle rejects the fit, even when all four corners
look legal. An exact shared boundary is allowed. No vertex is rounded to
fit an authored grant.

The [street proposal](rim-search.ts) traces accessible signed rows out
from the original road. Water, unusable grades, exclusions and the exact
edge can each shorten a walking collector. Each retained span must meet
at least two cross streets. The [reader](block-streets.ts) rechecks both
ends, every rung, grade and full one-station shoulder against original
terrain. It does not trust a clipped preview or a proposal's terrain mask.
The old public road can leave the district and return; that is not a
licence to pave beyond the outline. This is a bounded search, not an
optimal land subdivision. It retains at most one span per column. Motor
profiles still require **all** their original rows and complete widths
or the solve fails. There are no polygon holes or free-angle collectors.

[Held-out Standard tests](../../../../tests/integration/settlement/site-block-streets.test.ts)
use a tapered 10-corner polygon with an inlet, a pinned local light and
two independently specified uses. At 7.5 m pitch the polygon covers
214,396.875 m², including water and unbuildable margins. The west run
places 26 buildings, grades 480 stations for foundations and 1,036 with
their collars, and adds 479 connected dry street stations. Six collectors
span between 7 and 56 intervals. Indexed ground plates cover 8,237.89 m²
(3.84% of the whole polygon, **not** the 27.18% grading allowance).
Reversing the axes and changing the seed puts a through-river beside the
road: three collectors stay on the dry bank, 25 premises occupy 7,778.23
m² and the river remains untouched. The [cold native audit](../../../../tests/integration/settlement/street-pairs.ts)
covers 57 and 37 affected pages respectively, including halo neighbours,
with a 1,766,704-byte peak draw, display and cooked contact total.
These are irregular mixed-use footprints, not downtown-density evidence.
Reproduce with `vitest run tests/integration/settlement/site-block-streets.test.ts -t outlined`.

### Oblique pedestrian streets with measured frontage

The optional `urbanAxisSitePack` replaces, **not supplements**, the old
`urbanrims` reader. Version 1.1.0 retains polygons and adds
`urbanrims:promenade(groupId, pathShape)`. A 1.0.0 installation has no
such authority. In **Street districts beyond the map**, specify two signed
station **centres** in **Promenade ends** (e.g. `-65,-18; -13,-12`), not the
polygon's station corners. In a sketch, one frontage can request
`promenade: [[-65, -18], [-13, -12]]`; its other uses with the exact
same bounds inherit that alignment. Reversed pairs agree. Requests with
different anchors, motor profiles, or subdivision in the same bounds
conflict. The new edition is not the independent `promenade` course pack.

[The survey](promenade-network.ts) connects both ends to the _same_
pre-existing dry arterial. Each tie, the swept area, and its grading collar
must fit the original permissions, real terrain, water and any polygon.
This implementation supports a straight, oblique interior with short
transitions into the return streets. The longer axis must be parallel
to the artery, span at most 128 cells and displace at least six cells
laterally. Deduct four cells from the length for the two ends. The resulting
absolute slope must be at most 1:4 and exactly representable as eighths,
twelfths or sixteenths. Pitch is 6–10 m; the survey period must exceed 0.39.
This bounds the [exact tangents](promenade.ts) available to the existing
native entrance reader. It does not grant arbitrary yaw, diagonally rotated
grading pads, curves on demand, continuous motor lanes or additional lots.

Only the earthwork and final common landing use the cardinal grid.
[The mesh](../../builders/site/promenade.ts) clips the centre surface,
both 12 cm flush kerbs and walkways independently to each signed tile.
Each station reopens the same two rational cuts from the endpoints.
The width is measured perpendicular to the constant-slope interior, not
along the grid. Remaining side strips are public walking setbacks.
The solver must find a real provider whose footprint fits after rotation
and whose door connects to the signed landing. No silent unturned
building or fall back to a rectangular street.

[Two cold ordinary generations](../../../../tests/integration/settlement/site-block-streets.test.ts)
use a 7.5 m pitch, so the central walking surface measures 3.705 m.
At seed 11902 a 1:8 line reaches six houses and four apartment buildings;
seed 238 transposes the chart and traverses a −1:6 slope with five houses
and four apartment buildings. [Independent section checks](../../../../tests/integration/settlement/street-promenade.ts)
compare both indexed sides of each cut, page seams, near/far triangles and
separately cooked support, including refusal of moved geometry or contacts.
[Entrance checks](../../../../tests/integration/settlement/street-fronts.ts)
trace the measured door leaf through the bent apron to the pavement.
These are bounded mixed frontages, not evidence of a full organic metropolis.
Reproduce with `vitest run tests/integration/settlement/site-block-streets.test.ts -t promenade`
after selecting version 1.1.0 in the Standard installation.

### Oblique walks with an explicit clear width

Install **only** `urbanWalkSitePack` for `urbanrims` 1.2.0. An old catalog
must retain the original reader. In **Street districts beyond the map**,
set **Clear promenade sidewalk per side (m)**, or author
`urbanrims:sidewalk(groupId, metres)` / `walkWidth: 1.18` on a frontage.
This is the clear distance on **each** side, measured perpendicular from
the outer 12 cm kerb to the edge of the paving. At pitch 7.5 m the usual
walking surface is 3.705 m wide, so both walks and both kerbs occupy
**6.305 m** across a 1.18 m request. The section must be at least 0.90 m
per sidewalk and must satisfy
`(0.247 × pitch + 0.12 + walkWidth) × hypot(1, slope) ≤ pitch / 2 − 0.02`.
The 2 cm reserve is measured on the survey axis. An impossible or
conflicting request is not narrowed. No traffic, street furniture or
additional surface provider is implied.

A second role in the same exact volume may independently request
`subdivide: true`. Neither an overlapping volume nor another district
can lend that right. Pairing on an oblique alignment requires the measured
walk. With no width, the earlier full-tile shoulder and fit policy still apply.
For example, the held-out 1:6 run uses two ordinary frontage roles:

```ts
const bounds = { min: [-70, -31], end: [-4, 45] };
const frontages = [
  {
    ...bounds,
    id: "homes",
    type: "built:Dwelling",
    count: [4, 4],
    floors: [1, 2],
    promenade: [
      [-50, -19],
      [-10, -13],
    ],
  },
  {
    ...bounds,
    id: "residents",
    type: "built:MultiFamily",
    count: [4, 4],
    floors: [3, 7],
    walkWidth: 1.18,
    subdivide: true,
  },
];
```

Each signed page reconstructs the actual outer cut on both sides.
The last station tapers into the original full hub; intermediate cuts
do not follow the raster boundary. At a doorway, the two
`street.promenade.<x>.<z>.flare.start/end` wings widen only the outer
walk. The existing level landing stays fixed, so another page can
reopen the kerb without borrowing the building's draw buffers. A landing
must own the nearer actual kerb, including at both longitudinal cuts.
The measured rotated native envelope may move toward that landing by
`advanceMm` (positive millimetres along the **cardinal** pad direction,
not along the tilted facade). The body and doorway translate together.
There is at least 20 cm of remaining pad depth before the original dry
shoulder, and both joints must fit. A bounded search tries full, half and
quarter advances up to 6 m; below 50 mm or without a valid new joint, it
retains the centred pose. Cold validation independently recomputes the
millimetres, including before reuse of a measured stock template. A
one-millimetre alteration, substituted section or displaced contact fails.

| Seed  | Interior                     |               Buildings | Pages with a pair | Mean door to axis, centred → fitted |
| ----- | ---------------------------- | ----------------------: | ----------------: | ----------------------------------: |
| 11902 | 362.8 m at 1:8               | 6 houses + 4 apartments |                 1 |                     13.14 → 11.47 m |
| 238   | 365.0 m at −1:6 (transposed) | 5 houses + 4 apartments |                 3 |                     13.39 → 11.95 m |
| 1627  | 273.7 m at 1:6               | 4 houses + 4 apartments |                 2 |                     13.15 → 11.76 m |

The baseline in the table centres **the same owners on the same pads**;
it is not a comparison of two seed-dependent layouts. Seed 1627 has
1,368 m² of measured ground slabs, 96 foundation stations and 240 stations
including the exclusive collars. Its largest checked signed packet is
1,753,278 bytes. No triangle, address or packet ceiling was raised. At
7.5 m pitch even the smallest 3×3 pad and its two side clearances still
use 37.5 m of frontage: these are mixed low-density blocks, not a city core.

**Visual check.** The two rows below use the same seed 11902, camera
and axis. The earlier edition uses full shoulders. The second requests
the measured walks, exact counts and paired lots; some addresses therefore
move. These are Babylon/WebGL2 views of real independently checked near
geometry after a cold restore, translated by page origins into one 5×5
window (eight resident buildings). The second window drew 139,404
triangles in 106 draws. They are local software-rendered Chromium
captures, not an interactive performance or hardware claim.

| Edition | Aerial                                                                               | Street                                                                           |
| ------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 1.1     | ![Full-width station shoulders](images/promenade-before-aerial.jpg)                  | ![Original walking setbacks](images/promenade-before-street.jpg)                 |
| 1.2     | ![Two measured walks, with local entrance flares](images/promenade-after-aerial.jpg) | ![Continuous lip and narrower front setbacks](images/promenade-after-street.jpg) |

The shorter run (seed 1627) drew eight buildings, 213,725 triangles and
100 draws in another 5×5 near window. The ground is visible outside the
swept walks. The signed reader currently has near and far projections, not
a third medium LOD. The tests check both projections, independently cooked
contact and page seams; the screenshots show near only. These are stable
construction part labels and contacts, not a new optical recognition test.

![Paired frontage on a second oblique street](images/promenade-compact-aerial.jpg)
![Street view between two lines of mixed buildings](images/promenade-compact-street.jpg)

Run `vitest run tests/integration/settlement/site-block-streets.test.ts -t 'measured sidewalk|promenade'`
with the 1.2.0 reader selected.

### Opt-in mutual lateral grading (`urbanpairs` 1.1.0)

Set both `subdivide: true` and `sharedGrade: true` on **each** consenting
frontage group (ordinary operations `urbanpairs:subdivide(key)` and
`urbanpairs:sidegrade(key)`). Consent belongs to one service, not to a
whole outline, style, street or district. This is permission, not an
instruction to force neighbours together. Missing consent keeps exclusive
grading. A second role cannot donate the first role's clearance.

Two full dry fits can share just one outer **lateral** station column,
never a foundation, entrance or door walk. They need the same signed
volume, public street, facing side, landing row (or one exact swept
alignment) and identical height. Separation in the lateral dimension is
`(widthA + widthB) / 2 + 1` stations. A corner touch, a transverse public
lane through the side strip, a third reservation or a mismatch of even
one millimetre is not admitted. The original public contact at the front
tip remains intact. Both the bounded solver and cold receiver account
for the entire footprint. No generic capability authorizes more than
two owners on one opted-in page or changes the page, face or search budget.

Local ordinary cold-read checks (`site-block-streets.test.ts -t 'shared side grade'`):
the foundation and graded columns count **stations**, not projected building
area. Ground area uses indexed base/floor slab triangles, not roof extents.
The last column measures the narrowest lateral gap between indexed owner
envelopes inclusive of their entrance walks for a sharing pair.

| Seed | Pitch | Owners | Mutual strips | Foundation | Unique incl. grade | Ground area | Min gap |
| ---- | ----- | ------ | ------------- | ---------- | ------------------ | ----------- | ------- |
| 123  | 6 m   | 13     | 2             | 159        | 385                | 2,334 m²    | 12.96 m |
| 157  | 6.7 m | 12     | 4             | 144        | 340                | 2,029 m²    | 15.97 m |
| 447  | 7.5 m | 10     | 2             | 114        | 282                | 1,531 m²    | 16.85 m |

Seed 157, transposed block: six houses, six apartment buildings, including
one mutual strip between different services. These are local Chromium
Babylon/WebGL2 software captures of the checked signed near pages, not a
mobile benchmark. The 5×4 window drew 143,228 triangles in 81 draws.

![Transposed block, overhead view of real land take](images/grade-aerial.jpg)
![Two side neighbours, their entrance walks and street return](images/grade-bird.jpg)

**What this does not fix.** In a matched cold read of `gradeAxis()` at seed
447, removing only `sharedGrade` retained all six houses and four apartment
buildings on the same 1:6 alignment. Both 1.18 m walks were measured at
near and far with cooked contacts. The straight tangent between the
transition cuts is 357.36 m on each side; the complete centreline from
terminal cut to terminal cut is 387.41 m including two 15.026 m returns.
No parks or deliberately reserved passages were subtracted. For each side
the QA projected first-floor front masonry endpoints enclosing the actual
door onto that tangent and merged overlapping spans. These are facade
envelopes including openings, not silhouettes, roof widths or lot claims.
Gaps include uncovered tangent ends. Arrows compare **exclusive → mutual**
with identical counts and services, not identical lot assignments.

| Side | Owners | Facade spans    | Of tangent     | Of whole       | Longest gap       |
| ---- | ------ | --------------- | -------------- | -------------- | ----------------- |
| +X   | 5 → 6  | 56.72 → 75.08 m | 15.87 → 21.01% | 14.64 → 19.38% | 176.32 → 130.82 m |
| −X   | 5 → 4  | 72.23 → 54.51 m | 20.21 → 15.25% | 18.64 → 14.07% | 111.41 → 143.72 m |

Total ground slabs changed from 1,522 to 1,531 m². The same 114 foundation
stations occupied 290 → 282 distinct stations including the collars.
The −X longest **internal** gap fell to 39.22 m, but a long unbuilt end
replaced it. Less exclusive earthwork is not a frontage continuity
objective and these views do not establish dense downtown development.

### Balancing measured promenades (`urbanrims` 1.3.0)

Choose **Prefer shorter gaps between entrances** once in an exact shared
district, or set `continuity: true` / `urbanrims:continuity(groupId)`.
The same district needs a `promenade` and `walkWidth`, not necessarily on
the same service. Install `urbanContinuitySitePack` instead of
`urbanWalkSitePack`. No old pin acquires this operation. Omitting the
preference uses the original order. No new geometry receipt is trusted.

The public street, setbacks, floors, pins, count bounds and page limits
are fixed first. On each side of the straight tangent, the planner removes
protected intervals, water and obstructions along the depth needed by the
shallowest eligible offer, including its rear margin. It ranks existing
entrance candidates by the longest available gap they split, then the
longer of the two remaining intervals, then existing affinity and stable
identity. Both end gaps count. For a common tangent the pitch-to-metres
factor is constant, so the ordering uses integer slots, not rounded yaw.
Only the **ordering** uses entrance stations. Physical reservations, stock,
native landings and checks are unchanged. The test separately measures
the resulting facade spans from indexed ground-floor jambs and doors.

One guided pass tries the required counts. A dead end restores reservations
before the original capacity-first search; already measured candidates and
the same 180,000 probes and 300,000 face credits are reused. No new budget
is granted. If the optimistic owner bound already equals the minimum,
capacity wins from the start. Seed 11902 therefore keeps the original ten
owners on nine pages, **including** its 182.38 m gap. Optional infill can
only use the remaining budget after a complete minimum passed.

The paired tests replay the same requests with only this preference off
and on, preserve the pinned beacon and both 1.18 m walks and leave the
street graph unchanged. **Longest** is the worst eligible gap, including
ends, between projected front masonry spans; **frontage** is their union.
It is not a sum of paper parcel widths.

| Seed / side | Eligible length | Owners | Longest gap       | Frontage        |
| ----------- | --------------: | ------ | ----------------- | --------------- |
| 447 / −X    |        357.36 m | 4 → 5  | 143.72 → 122.29 m | 54.51 → 64.98 m |
| 447 / +X    |        357.36 m | 6 → 5  | 130.82 → 123.02 m | 75.08 → 65.82 m |
| 215 / −Z    |        302.33 m | 2 → 3  | 174.31 → 152.99 m | 36.29 → 36.54 m |
| 215 / +Z    |        355.24 m | 5 → 4  | 111.30 → 72.71 m  | 56.70 → 55.80 m |

For 447 the eligible length is the full tangent (387.41 m including
returns, with no marked exclusions). Across both sides total frontage is
129.58 → 130.80 m and ground slabs 1,531 → 1,550 m². There are still 114
foundation and 282 unique graded stations. The largest checked new packet
is 1,760,700 bytes. Seed 215 rotates the axis and removes a 52.91 m
polygon recess from the negative side of a 355.24 m tangent (385.27 m
including returns). Whole-tangent −Z gap without deducting the recess:
284.20 → 152.99 m. Actual total spans are **92.99 → 92.34 m**, slabs
1,112 → 1,102 m². The new plan checks 18 pages and the largest packet is
1,541,226 bytes. A better spread need not add built area. The objective
is a bounded preference, not a global minimum or a dense-core guarantee.

Run `vitest run tests/integration/settlement/site-block-streets.test.ts -t 'frontage continuity'`
with the 1.3 reader. Coverage includes cold indexed readback, eligibility
of the protected recess, service reordering, immutable pins, malformed
or duplicate claims and older reader refusal.

### One building across a signed page seam (`urbanpairs` 1.2.0)

A station page is a streaming boundary, not necessarily a property line.
The [opt-in reader](../../../../apps/client/composition/site/urban-seam.edition.ts)
uses exact lock `75ac9fc40b738f2adaff5150ef5b54aaab00f04cc7037c8c973ddebad74d93ee`.
A host must explicitly grant its Site layout capability. Discovering the
reader does not change the default World writer. For **each** consenting
frontage role, request `subdivide: true` and `pageSeam: true`
(`urbanpairs:subdivide(key)`, `urbanpairs:seam(key)`). This permits, but
does not demand, one street-facing foundation row across an 8×8 boundary.
A full, ordinary single-page fit remains legal. Shared lateral grading
and the preference for continuity are independent permissions.

The [cut](page-seam.ts) follows the original cardinal foundation and
street landing, not the oblique facade normal. The centre and front edge
must occupy two neighbouring pages on one axis. No side, rear or corner
cut, detached overhang, proxy foundation or bisected approach qualifies.
The pitch must be an exact multiple of 1/32768 m within the normal station
range (7.5 m qualifies, 7.49 m does not). This keeps the half-station
residual and both local cuts representable as native Float32. No input
snapping or rounding changes the requested geometry.

- The solver reserves the entire dry pad and its grading ring once. Both
  pages independently consume one owner position, with the same domain
  requirement and a maximum of two positions per authorised page.
  A failed branch rolls back both debits. One immutable plot and one
  World receipt, not a duplicate building, supply both sparse lookups.
- Each affected page reserves the conservative **estimate**
  `ceil(wholeStockBytes × 256 / 180)` inside the existing 1.5 MiB stock
  allowance: an attributed triangle can clip to a four-vertex, two-face
  polygon. The 300,000 native measurement credits and separate 300,000
  indexed page audit credits are unchanged. The actual whole page must
  additionally fit its 3 MiB transfer, display and physical budget.
- The [native sink](../../builders/site/split-stock.ts) constructs the
  same variant in centre-page coordinates on either visit. It clips
  solid and visible facets at the same plane, tracks shading attributes
  and retains coplanar faces only at home. It never adds a cut wall.
  A real near-grade solid face must span at least one metre of seam
  and reach at least 10 cm into both pieces. The landing remains complete
  on the street page. Each piece is cooked locally; reporting counts
  the durable owner once when both are resident.
- On a diagonal measured walk a reserved station may be mostly bare
  soil. The physical reader probes an interior triangle and the actual
  positive-edge interval of the issued panels rather than assuming
  the middle of every reserved cell is stone. Independent indexed
  pavement and landing verification remains mandatory.

#### Controlled comparison

Both runs use the same seed, 7.5 m pitch, ten owners (six homes and four
apartment buildings), fixed beacon, unchanged street and two clear 1.18 m
walks. Both allow subdivision and request shorter frontage gaps. **Only**
the seam permission is new in the second request. The earlier reader is
the exact `2a0a9be7…` Standard. On seed 11902 the same no-seam command on
the new reader matched all 25 old page owner bounds, material slots,
semantic runs and position, normal, colour and index buffers byte for byte.
The original reader still rejects the new operation.

| Seed / side | Eligible tangent | Owners | Longest empty interval | Projected facade |
| ----------- | ---------------: | -----: | ---------------------: | ---------------: |
| 11902 / −Z  |         355.24 m |  4 → 5 |       182.38 → 99.34 m |  55.52 → 66.50 m |
| 11902 / +Z  |         355.24 m |  6 → 5 |        61.45 → 76.86 m |  75.47 → 64.73 m |
| 447 / −X    |         357.36 m |  5 → 4 |       122.29 → 91.03 m |  64.98 → 56.38 m |
| 447 / +X    |         357.36 m |  5 → 6 |       123.02 → 81.92 m |  65.82 → 75.31 m |

Whole lengths with the original transitions are 385.27 and 387.41 m.
No park was deducted. As above the intervals include each tangent end and
measure actual ground-floor masonry, not the width of a nominal lot.
The longest gap on the +Z side of 11902 **increased**. Total facade grew
only from 130.99 to 131.23 m and 130.80 to 131.69 m. Structural ground
slabs, excluding landing and grading, changed from 1,552.02 to 1,552.19 m²
and 1,549.59 to 1,557.68 m². Minimum native body distance beyond the clear
walk changed from 5.39 to 5.33 m and 6.53 to 6.52 m. This improves placement
choices across streaming boundaries; it does not establish downtown density.

The [independent checks](../../../../tests/integration/settlement/street-seams.ts)
recovered the following physical partitions, including both directions on X:

| Seed  | Home → street page | Actual structural area at home + peer | Matching seam edges |
| ----- | ------------------ | ------------------------------------: | ------------------: |
| 11902 | (−5,−3) → (−5,−2)  |                     182.60 + 75.13 m² |                 242 |
| 447   | (2,−3) → (3,−3)    |                      57.69 + 33.90 m² |                 170 |
| 447   | (4,−6) → (3,−6)    |                      54.69 + 33.21 m² |                 170 |

The near and far requests retain the same signed compact exterior detail.
Per-fragment identity, cut positions, normals, colours and material slots
matched exactly. Summed absolute surface-area error versus the independently
rebuilt uncut template was under 0.001 m² per owner. A fresh 5×5 Havok
window around the first split of each seed checked grade and overhead
owner hits on and either side of the joint. Peak measured packet + display
key + cooked charge within these windows was **1,529,828** and **1,641,098**
bytes per page, respectively. These are measured page charges, not
device memory or frame-time estimates. A missing peer, duplicate home,
8 mm torn base, unlinked receiver or missing grant cannot pass the check.

Run `vitest run tests/integration/settlement/site-block-streets.test.ts -t 'signed page seam'`.

![Cold signed promenade, seed 11902; the three-storey apartment spans two chunks.](../../builders/site/site-split-frontage.jpg)

## Fitting native side streets without imaginary corners

The opt-in **urbanrims 1.4.0** reader requires the authenticated **urbanpairs
1.2.0** foundation reader. It does not activate itself in the default catalog.
No new author syntax: only a measured promenade with an explicit clear
sidewalk may use this narrower proof. The same roles, provider choices, hard
pins, station ownership, setback policy and work limits remain in force.

The first refusal in the 6 m residential survey was not a packed page.
The apartment proposals were discarded **before** the first owner could
be reserved. Combining the furthest X of one eave with the furthest Z
of a different component created a fictitious corner. For one candidate
the old box needed 9.210 m of half-depth. The native body instead reached
8.936 m behind the centre and 8.414 m forward. Rebuilding those discarded
offers at other storey counts exhausted the 300,000-face allowance before
the final multi-page audit could even start.

- Keep the old computation whenever the centred box fits. Otherwise,
  project **every** referenced corner onto the pad's signed axes in the
  existing charged stock observation, including roof and optical surfaces.
  Every triangle is convex. Reject if its exact support leaves less than
  0.1 mm numerical reserve. The inward check is before any advance. A shift
  cannot rescue a rear overrun. An uncached bearing pays the full debit.
- The loaded page recomputes these extrema, including when only one half
  of the building is resident. It cannot inherit a frontier DTO's permission.
  On one identical 30 × 18 m pad two actual five-storey variants reach
  8.925 m and 9.039 m toward the street. Only the first is admitted.
- The forward access still turns beyond the entire native body and
  preserves the original public lip. For the new fit, compare both walk
  centre segments with all four **finite** sides, not a fictitious line
  continuing behind the doorway. Both quadrilaterals must remain strictly
  convex. The required radius is still 0.337 m including skin and margin.
  A steeper reversed 447 survey is refused at 6 m but succeeds at 6.25 m.
  At 7.5 m the 11902 and 447 comparison plans kept their original plots.

### Same eleven required services at two physical scales

Seed 11902, one older detached home, six apartment buildings with three
to seven storeys allowed and four shops, three material palettes. Same
signed endpoints and station counts, 1.18 m clear sidewalk on each side.
The original reader fails atomically at 6 m. The earlier **7.5 m** success
is the comparison, not a claim of infill on the same metric land.

| Side | Owners | Ground-floor facade | Covered tangent |      Longest gap |
| ---- | -----: | ------------------: | --------------: | ---------------: |
| −Z   |      5 |     98.04 → 98.04 m |  27.60 → 34.50% | 109.83 → 84.18 m |
| +Z   |      6 |   117.11 → 115.48 m |  32.97 → 40.63% |  53.99 → 40.46 m |

The tangent per side shortens from 355.24 to 284.19 m (385.27 to
308.22 m including transitions). No gaps or parks were deducted. Combined
facade coverage rises from **30.28% to 37.57%**. Absolute ground slabs
fall slightly, 3,395.63 → 3,373.30 m². Within the same 199 foundation
cells this changes actual slab coverage from 30.34% to 47.09%, excluding
aprons and shoulders. The minimum native body distance outside the clear
walk changes from 5.30 to 3.39 m. This is not continuous downtown frontage.

The [physical check](../../../../tests/integration/settlement/street-support.ts)
rebuilds uncut native stock independently of the pad projection, checks
both indexed tiers and matches every nominated oriented solid triangle
to the independently cooked near input. Far displays are **not** licensed
for physics. The common width is checked along both centre segments with a
distance lower bound. A real 5 × 5 near Havok window around the cut
apartment peaks at 1,582,868 bytes per page including contact and display
key. This is a packet check, not a GPU or mobile performance measurement.

Run `vitest run tests/integration/settlement/site-block-streets.test.ts -t 'native support|signed page seam'`.

### A lateral page seam is not a torn doorway (urbanpairs 1.3.0)

The opt-in `urbanLateralCatalog` pairs **urbanrims 1.4.0** with **urbanpairs
1.3.0**. Existing 1.2.0 page-seam and 1.4.0 native-support catalogs remain
separately readable. The ordinary installer is unchanged. A role must grant
`subdivide: true`, `pageSeam: true` **and** `sideSeam: true` (the additional
`urbanpairs:lateral` operation on that role ID). Services in the same
volume do not inherit this concession. It offers another candidate, never
a compulsory split, new page budget or a second copy of the address.

1. Integer station bounds determine the **one** transverse cut and both
   signed page keys. A corner split, rear cut, or a landing in a third page
   is invalid. The earlier front-row grant is still a distinct alternative.
2. Register the native door selector beside the exact installer-bound rigid
   construction pair. Before clipping any given threshold or paved approach
   face, check every corner against the cut. The whole entrance, including
   diagonal wings, must stay strictly on the centre page. A missing door,
   absent physical bearing or coincident entry is not a supported cut.
3. Both cells still reserve the whole conservative clipping charge. Both
   reconstruct and compare actual indexed streams; there is one placement,
   stable identity and entrance. Every changed page must pass the normal
   charged dense audit (including all relevant neighbours) before commit.
   If the reader or issued grant is missing, do not reinterpret the split.

**Same-input comparison** (`sideDistrict`, seed 11902). One 1:6 promenade
from (−53,−19) to (−13,−13), 6.25 m pitch and unchanged 1.18 m sidewalks.
Three homes, three to four two-storey apartment buildings and two shops;
only the latter two roles opt in. The protected beacon, district boundary,
existing grading permissions, providers and street are identical.

| Measured after cold restore          | Original authority | Lateral cuts allowed |
| ------------------------------------ | -----------------: | -------------------: |
| Distinct premises, minus / plus side |              4 / 4 |                5 / 4 |
| Ground-floor plate area              |        1,936.18 m² |          2,143.92 m² |
| Indexed frontage, minus / plus       |    61.82 / 71.02 m |      79.80 / 68.14 m |
| Longest blank, minus / plus          |    45.10 / 40.92 m |      45.10 / 42.56 m |

The whole street is 246.81 m per side; 221.77 m per side is eligible after
the two terminal transitions. The extra optional apartment does not improve
every gap. The original authority can already fit nine by rearranging the
street **if the fourth apartment is mandatory**. This is a measured gain
in optional infill, not a new fundamental capacity bound or proof of a
finished metropolis.

Two apartments and one store span lateral seams. Their near and far compact
exteriors have 115, 147 and 120 matched cut edges. Absolute per-material
and per-slot area drift summed to less than 0.001 m² per split versus the
uncut native stock. A 5×5 near Havok window at the first apartment, home
(−3,−2) and peer (−4,−2), checked floor and upper owner rays on and around
the joint, including missing/duplicated page controls. Peak packet + display
key + cooked charge was 838,850 bytes per page. This is not a device RAM,
mobile frame-rate or live traffic test.

A second, 6 m pitch survey moves the oblique alignment two stations. With
the original permission the exact mix of six houses, two apartments and
two shops is refused atomically. With side cuts it admits all ten, and
all four five-station-wide addresses use the extra permission. This checks
reachability at a different boundary phase. A transposed 7.5 m survey
(seed 447) independently reverses the cut direction and checks a Z seam
from (3,−4) to (3,−3), retaining the unrelated storey pins.

Run `vitest run tests/integration/settlement/site-block-streets.test.ts -t 'lateral seam'`.

## Finite public approaches

A director can reserve a straight sightline on a public route feeding a
district. For example, one of the west groups in a subdivided survey can
specify `"publicLead": [[-65,11],[-13,11]]` when the existing local road
exits west at (0,11). The [opt-in edition](../../../../apps/client/composition/site/urban-seam.edition.ts)
links `urbanrims` 1.5.0. The two endpoints become a metric path in an
`urbanrims:lead` requirement; no builder, seed or literal frontage choice
is named. Standard defaults and old permits do not acquire this operation.

- Place one segment 10–128 stations long on the outward axis of an
  existing surveyed road, within one authorized block domain. Either
  endpoint order works. Domains may combine independent uses and a
  diagonal promenade. An extra shape cannot authorize a new road.
- A [fixed endpoint, tangent and two transition rows](public-lead.ts)
  at each end leave the original outside road arms intact. The central
  stations follow the exact axis. Interpolating inward from the measured
  joins avoids inventing a closed 2×2 pocket at the transitions. Without
  an explicit segment the original lateral variation remains.
- The [bearing check](lead-bearing.ts) requires the entire swing envelope,
  with a one-station collar, to stay in the grant and any polygon, dry,
  unoccupied and grade-compatible. The extra reads are charged to the
  existing search allowance. Neither this operation nor a view of the
  road grants a new crossing, extra pages or new building occupancy.

The [two-angle comparison](images/README.md#two-oblique-streets-in-one-retained-world)
is the **before** view. On both cold runs all twelve premises and their
door/approach proofs remain intact; the large frontage gaps in that table
remain. A turn station here means a row spanning two lateral cells, not
an angular turn counted from rendered vertices. A loop is two successive
rows sharing both cells.

| Seed  | Lead | Turn stations before → after | 2×2 loops before → after |
| ----- | ---- | ---------------------------- | ------------------------ |
| 70112 | West | 14 → 2                       | 1 → 0                    |
| 70112 | East | 16 → 2                       | 2 → 0                    |
| 4532  | West | 13 → 1                       | 2 → 0                    |

Seed 4532 leaves the east outlet unconstrained: three eastern native pages
match the old geometry. At each commissioned lead, [indexed readback](../../../../tests/integration/settlement/lead-survey.ts)
checks both halves of five internal page seams at both detail levels:
3.705 m centre path, 0.12 m flush edge stone and 1.7775 m walk per side,
plus the outside pavement triangles at both ends. The physical read rejects
relabeled edge stone and a 40 mm floor displacement. This is a finite
pedestrian feeder, not arbitrary spline roads or a density improvement.

Run `vitest run tests/integration/settlement/city-directions.test.ts -t 'finite public'`.

## Bounded infill after a proved street prefix

`urbanrims` **1.6.0** is a separately pinned optional edition. No new
author operator or increase in face, byte, page, search or worker budgets.
The [add-one audit](dense-proof.ts) can reuse work inside one synchronous
attempt only. To qualify, subdivision and continuity must both be requested
in the volume gaining the new owner. One district cannot lend that
permission to the next.

The first accepted layout pays for every owner, neighbor and terrain halo.
On an append, the complete signed field is still independently checked.
The exact request, catalog, seed, survey, street graph, stencil dimensions
and each old plot in its original order must match. The new foundation,
one-station collar (including the actual doorway landing), and two-station
terrain stencil invalidate every page they reach. Even an otherwise
unchanged page needs the same ordered local owner roster. A changed
or reordered source requires a complete proof; an abandoned candidate
neither grants credit nor overwrites the last accepted prefix.

The search pays construction plus indexed solid and owner faces on every
revisited page and a comparison on each reused page. Reuse does not reduce
the **complete world's** own charge: all page proofs contribute their full
costs, each capped at 3 MiB including contact and display keys. No credit
or page mesh crosses a Worker, World or save boundary. A cold read pays
for the whole world independently.

The [same two angled streets](images/README.md#two-oblique-streets-in-one-retained-world)
were generated with identical Director input before and after the
policy change. The first twelve premises, their positions, floors and
street graphs did not change. Before, checking the first optional office
meant building 36 pages after 34 had already been checked: it ran out
of work before the physical verdict. Now four pages are rebuilt, including
two previously surveyed neighbors. Measured exterior ground-floor walls
and base slabs (not reservations) give:

| Seed  | Occupied front, m | Largest gap over four sides, m | Actual base area, m² | Through 13th owner / final cold cost |
| ----- | ----------------- | ------------------------------ | -------------------- | ------------------------------------ |
| 70112 | 197.53 → 221.12   | 189.70 → 163.70                | 2,902.71 → 3,346.36  | 249,968 / 232,846                    |
| 4532  | 201.02 → 224.94   | 188.95 → 164.19                | 2,956.21 → 3,406.08  | 254,870 / 235,856                    |

Only the east −Z side gained frontage: its longest gap shrank to 154.83
and 153.93 m respectively. The east +Z side is now limiting. Neither
west side changed. The next candidate touches nine pages and exhausted
the cumulative 300,000-credit attempt before a full verdict. The twelve
required plus one optional premises remain a sparse neighborhood, not
a filled downtown. The [independent census](../../../../tests/integration/settlement/street-capacity.ts)
also checks page charges, changed neighboring ground, duplicate owners,
bad door and grade, other district permissions, stale order and cancellation.

Run `vitest run tests/integration/settlement/city-directions.test.ts -t 'unchanged-prefix'`.

## Compact cross-axis holdout (existing 1.6 receipt)

Another [ordinary generation request](../../../../tests/integration/settlement/city-directions.test.ts)
uses **one** short northbound mixed-use street in the opt-in 1.6 catalog
above. No new author operation, provider, planner or geometry path. It
requests 4–5 dwellings, 2–3 apartment buildings, 2–3 shops and 1–2 offices
in a shared 38 × 53 station district. Heights range from one to seven
storeys with two local palettes and one inherited palette. A separate
beacon is pinned at (17, 5). Each role permits bilateral grading, subdivision
and both checked seam orientations. All four groups together charge 8,056
stations of the 16,384 survey allowance.

The original line joins (34, −55) to (28, −15). The shifted request moves
**both** anchors one station east, 6.25 m, keeping the northbound public
lead at X = 11 and both 1.15 m walks unchanged. The street has a −1:6
interior tangent, 221.77 m eligible per side (246.81 m including end
transitions). Empty ends count. These are **different authored requests**,
not an automatic search for the best street. Neither one pins a district
placement, shape, storey count or builder ID.

| Seed / offset | Owners −X / +X | Wall −X / +X, m | Coverage | Longest gap −X / +X, m | Base / pad area, m² | Cold proof work |
| ------------- | -------------: | --------------: | -------: | ---------------------: | ------------------: | --------------: |
| 45813 / 0     |          6 / 4 |   93.78 / 60.91 |   34.88% |          23.31 / 83.03 |   2259.99 / 5859.38 |          110409 |
| 45813 / +1    |          5 / 5 |   88.20 / 81.34 |   38.23% |          45.58 / 51.16 |   2634.36 / 6484.38 |          126056 |
| 7376 / 0      |          6 / 4 |   96.88 / 60.33 |   35.44% |          21.89 / 83.46 |   2318.85 / 5859.38 |          106545 |
| 7376 / +1     |          5 / 6 |   90.07 / 89.91 |   40.58% |          45.10 / 29.56 |   2741.59 / 6835.94 |          130574 |

The [independent facade reader](../../../../tests/integration/settlement/street-continuity.ts)
projects actual ground-floor walls along both sides. The pad is the physical
foundation allocation, not the entire land, rear collar or paved approach.
The base is the occupied ground slab, counted once even across a page cut.
The first comparison trades a house for a shop at the **same total count**;
the second gains a shop. Both reduce the worst gap but **worsen the −X
side**. This is not evidence of a dense downtown or a universal improvement
from moving a road.

Each cold read verifies the beacon, all role limits, street angle, all
entrances and both pavement tiers over nine pages. Four buildings per
layout span signed pages. The smallest measured section is a 1.60 m²
corner. The new compact fixture requires more than 1 m² on each half,
plus the original whole-plate, shared cut, physical doorstep, tint, normal
and per-part area checks. Existing larger fixtures retain their stricter
2 m² sectional sample. Neither number is a runtime fit allowance.
The complete independent readback fits 300,000 credits in each case.
A 6.5 m pitch at the unshifted 45813 line instead exhausts the bounded
search before a witness: no smaller minimum or replacement road is
published. That is not proof that no physical layout could fit.

Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/city-directions.test.ts -t 'compact mixed frontage' --maxWorkers=1 --minWorkers=1`.

## One-row foundation permission on two oblique streets

When the reservation grid itself blocks a doorway, another search through
the same addresses cannot create land. In the **optional 1.6** catalog, a
Director willing to have a foundation span two signed pages can check
**Allow a foundation across one page edge** on each consenting role
(`subdivide: true, pageSeam: true`). This comparison does **not** enable
`sideSeam`. One front row may lie in the adjoining page, with its full
entrance and landing. No third page, increase in page occupancy or work
allowances, shared foundation or reassigned public line is licensed by that flag.

The [paired generation checks](../../../../tests/integration/settlement/city-directions.test.ts)
use the same 7.5 m, two-direction survey above. Each pair changes **only**
the six role-local front-cut grants. Seeds 70112 and 70691 hold both
axial public leads. Seed 4532 retains ordinary lateral variation. These
are new solves; they may move district addresses and reassign optional
uses, but their street graphs and pinned local placement stay identical.
The denominator is 1,425.21 m of eligible tangent, both sides of both
streets including empty ends.

| Seed  | W −Z / +Z longest gaps, m      | E −Z / +Z longest gaps, m         | Wall coverage  | Ground plates, m² | Cold work       |
| ----- | ------------------------------ | --------------------------------- | -------------- | ----------------- | --------------- |
| 70112 | 156.25 / 91.80 → 97.63 / 80.09 | 154.83 / 163.70 → 111.80 / 107.48 | 15.52 → 17.26% | 3346.36 → 3818.67 | 232846 → 248978 |
| 4532  | 156.24 / 91.53 → 98.04 / 92.31 | 153.93 / 164.19 → 118.31 / 142.29 | 15.78 → 17.23% | 3406.08 → 3797.16 | 235856 → 229066 |
| 70691 | 156.40 / 91.71 → 92.44 / 91.71 | 199.54 / 164.65 → 154.61 / 111.03 | 15.44 → 16.97% | 3325.66 → 3736.54 | 240009 → 247751 |

Each pair goes from 13 premises to 14, three spanning a front edge.
The [physical checks](../../../../tests/integration/settlement/street-capacity.ts)
read both LODs of each split, match seam attributes and uncut native area,
recover each doorway, and refuse the same plan when **only that owner's
role** loses its grant. The largest gap on each street shrinks, not
necessarily both sides. On 4532 west +Z grows by 0.78 m; on 70691 that
side is unchanged. Coverage is still under 18%. This is evidence for
a real, bounded option, not an automatic city optimizer or a claim of
continuous street walls.

Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/city-directions.test.ts -t 'front-only grants' --maxWorkers=1 --minWorkers=1`.

## Scoring actual wall gaps without buying extra frontage

The optional `urbanrims@1.7.0` edition keeps the same service and terrain
contracts. It considers a move only in an explicitly continuity-ranked
district and only when **every** count is exact. With optional infill,
an earlier installation or no preference, it keeps the existing order.
This is a first placement in a new world, not a relocation of saved assets.

The [installed Buildings offer](../../../buildings/site.ts) identifies
which native parts are the door and which are its ground-floor masonry.
A [local gauge](wall-read.ts) observes the already charged compact
prototype vertices. It requires a thin street wall embracing the door,
not an estimate from roof width, lot pitch, port size or grading collar.
The [planner](continuity.ts) projects that measured span onto the actual
signed street tangent including the door advance. Missing evidence leaves
the address alone. The candidate at another address may generate a
different native variant, so it must supply its own measurement.

For each address in scarcity order, compare only the adjacent left and
right gaps. Preserve side, order, port, registered form, storeys, style,
bearing, size and level. Stay in the same uninterrupted dry interval.
Reduce the larger of the two gaps without losing any measured wall. A move must pass ordinary reservation of the entire affected
suffix, including bilateral collars and peer-page charges, then full
indexed approval. A failed attempt restores the original stack. Spending
on preferences stays in the first half of the original 180,000 proposals
and 300,000 face-work counters. No new receipt authorizes a split, and
a cold reader never trusts a planner's heuristic or measurement cache.

The same [paired cold tests](../../../../tests/integration/settlement/city-directions.test.ts)
compare 1.6 → 1.7 on identical exact-count requests. They remeasure
indexed ground walls, real bases and moved entrances, retain public roads
and pinned lamps, and reject a changed advance or a mismatched receiver.
The first two use **12** owners, two inclined tangents and no foundation
cut permission. The second exchanges X/Z throughout the authored survey.
The last uses a different 6.25 m pitch, four roles, ten owners, one
street and both cuts permitted. Both ends count, as in the survey above.

| Seed  | Longest gap first street − / + (m) | Second street − / + (m)           | Actual wall (m)  | Ground plates (m²) | Cold work        |
| ----- | ---------------------------------- | --------------------------------- | ---------------- | ------------------ | ---------------- |
| 70691 | 156.40 / 91.71 → 156.40 / 76.58    | 199.54 / 164.65 → 189.06 / 164.65 | 196.74 → 198.93  | 2887.40 → 2915.85  | 223804 → 214402  |
| 70112 | 155.95 / 91.64 → 155.95 / 76.76    | 189.27 / 164.69 unchanged         | 195.74 → 197.23  | 2874.72 → 2902.57  | 218744 → 218216  |
| 27542 | 44.78 / 42.03 unchanged            | —                                 | 169.23 unchanged | 2625.10 unchanged  | 113545 unchanged |

The first pair improves opposite sides on different streets; the second
does **not** improve the survey-wide maximum. The constrained third case
retains all its prior placements. No pair loses occupied street wall on
either side. This is not a global optimum, a guarantee of extra premises,
or a dense city: the long streets still have under 14% wall coverage.

Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/city-directions.test.ts -t 'measured gaps' --maxWorkers=1 --minWorkers=1`.

## Requiring ground frontage on each side of a mixed street

The opt-in `urbanrims@1.8.0` operation `urbanrims:wallShare(groupId, fraction)`
is a **hard minimum**, independent of the `continuity` ranking preference.
For example, give a service `wallShare: 0.35` to require buildings along
at least 35% of **each** side of its approved promenade. Specify this
once per common district, with a measured walk and exact counts for
all services sharing that district. The sidewalk, alignment and minimum
may be specified by different co-located groups. Other districts do not
contribute. A fraction must be above 0 and at most 1. Earlier receivers
reject this vocabulary; the ordinary installation is unchanged.

The [coverage judge](wall-share.ts) uses the entire street length per
side, including two full terminal hubs, returns and tapers. Parks, unusable
land and other gaps stay in the denominator. Only ground walls on the
constant-heading run earn credit. Project the independent registered
wall measurement at the actual physical pose, trim one millimetre at
each end for floating-point uncertainty and merge overlaps per side.
No credit comes from pavement, collars, roofs, a second LOD or split-page
copies. A missing measurement fails the claim. A station selection can
fail before the final page audit; the planner then tries another legal
selection under the original work limits. It never reduces the minimum,
borrows from the opposite side or grants more land. Cold validation
recreates the measurement and tests both sides against the saved request.

In the [two cold Composer cases](../../../../tests/integration/settlement/city-directions.test.ts),
each street is **259.31 m per side**, including 37.54 m beyond the
221.77 m central run. Both have 1.15 m clear sidewalk requirements and
five occupied sites per side. The first commissions two dwellings,
three apartment buildings, four shops and one office. The second swaps
axes and replaces a shop with another dwelling.

| Seed and target   | Observed ground walls − / + (m) | Minimum side    | Native ground plates (m²) | Cold work        |
| ----------------- | ------------------------------- | --------------- | ------------------------- | ---------------- |
| 729, none → 35%   | 106.65 / 85.66 → 101.28 / 91.31 | 33.04% → 35.21% | 3147.62 → 3155.39         | 127290 → 122282  |
| 34921, none → 33% | 93.36 / 85.68 unchanged         | 33.04%          | 2822.43 unchanged         | 120490 unchanged |

The first control would pass a **mean** 35% test. The new requirement
changes addresses, not road geometry or pinned objects. Increasing
coverage on the weaker side does not minimize gaps: the negative-side
longest gap on the tangent grows from 40.73 m to 46.85 m. The second
control already meets its target. Neither case establishes a continuous
downtown or general network coverage.

Both cases check all ten entrances, four split foundations and nine
pavement pages. A [Havok traversal](../../../../tests/integration/settlement/street-seams.ts)
follows the actual approach geometry from the street to two opposing
closed doors and back, covering 37.58 and 35.84 m respectively. A 100%
request fails without publication: the returns alone prevent that target.
Raising the saved minimum just above the shorter measured side also
fails independent verification.

A third survey (70112) requires 6% on each side of its western street
and allows optional infill only on the east. With 240,000 page work
units, exhausting the next optional candidate preserves all twelve
required addresses and the same road graph. With one unit even the
required roster must fail. No work or owner ceiling is raised.

Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/city-directions.test.ts -t 'real wall share' --maxWorkers=1 --minWorkers=1`.

## Exact integer street bearings (opt-in `urbanrims@1.9.0`)

This is the same `urbanrims:promenade` operation, not a new street type or
a new default installation. Earlier readers require a denominator of 8, 12
or 16. If a line was already admissible, its exact normal is unchanged.
For other lines the [survey](promenade.ts) now uses the complete interior
integer run and signed displacement. A street running 41 stations with
a −7 offset has 37 stations after the returns; its actual tangent in X/Z
is (−7, 37), not the nearest old heading. Reversed endpoints describe
the same street. An existing neighbouring street's normal or a multiple
of the correct normal cannot replace the actual receipt.

The [separate receiver](../../../../apps/client/composition/site/urban-seam.edition.ts)
retains the 6–10 m pitch, 128-station reach, at least six stations of
offset, 1:4 slope limit in **plan**, two dry public ties and existing
grade and access checks. Native foundations and entrances turn to face
the street; pad reservation, lot approach, and hard pins are not secretly
rotated. No new sidewalk, page, land or computational allowance is granted.
These are straight pedestrian sections with returns, not arbitrary splines
or a claim that a road can cut through difficult terrain.

[Cold integration](../../../../tests/integration/settlement/city-directions.test.ts)
recovers two nonparallel streets in one journal (seed 34921) at 6.25 m
pitch. The U-shaped local road has two public outlets. Each frontage
requires three houses, two apartment buildings, three shops, one office,
1.15 m clear walks and a minimum 20% ground-wall share on **each** side.
The pin in the original survey stays fixed. Among 18 assignments there
are eight split foundations and heights from one to seven storeys. Both
streets cross nine pavement pages, with near/far section checks and one
38.40 m two-entrance Havok round trip on the paired survey. A separate
transposed single-street request and another seed test both signs and
other ground. A ratio beyond the physical limit, a forged normal and an
impossible 100% wall requirement are rejected.

| Street (ΔX / ΔZ) | Whole side (m) | Walls −X / +X (m) | Longest central gaps −X / +X (m) | Actual ground plates (m²) |
| ---------------- | -------------: | ----------------: | -------------------------------: | ------------------------: |
| East −7 / 37     |         266.55 |     68.94 / 89.24 |                    52.02 / 53.97 |                   2525.35 |
| West +6 / 35     |         253.15 |     75.17 / 81.36 |                    51.27 / 50.29 |                   2486.17 |

The full length includes both end hubs and transitions. The gap columns
describe the uninterrupted **central** tangent only (228.99 and 215.60 m).
There is still substantial open land between the two public arms, repeated
roof forms and long unoccupied frontage. This is an angle and support
proof, not dense metropolitan coverage.

![CPU plan of the recovered paired survey](images/urban-bearing.png)

[Image source and reproduction](images/README.md#paired-surveyed-bearings).

## A maximum interruption is not a minimum share (opt-in `urbanrims@1.10.0`)

Use `urbanrims:maxWallGap(groupId, metres)` or the **Maximum blank street wall
per side** field on the [matching edition](../../../../apps/client/composition/site/urban-seam.edition.ts).
For example, `maxWallGap: 42` requires both sides to have occupied fronts
with no blank interval over 42 metres. It is optional, independent of the
soft `continuity` ordering and the hard `wallShare` fraction. Declare it
once per common volume with a surveyed promenade, a measured sidewalk and
exact service counts. A different service in those bounds may set a share.

The [judge](wall-share.ts) merges actual projected ground-floor wall
intervals separately on each side, trimming one millimetre per wall end for
floating-point error. It measures every intervening gap on the full
straight tangent, **including the two end gaps**. Signed setbacks, parks,
water and deliberately empty sites do not shrink that interval. The two
turning returns are outside the straight tangent; they still count in the
longer denominator of `wallShare`. A pad, roof, entrance flare, repeated
page clip or the other side cannot supply wall credit.

The ordinary guided draw gets first refusal. When it fails, a
[bounded second ordering](continuity.ts) tries to distribute the exact
roster over both sides, preferring unfilled bands. These are ordering hints
only. The solver neither moves a pinned owner nor grants a new station. The
branch shares the original search, measurement and page budgets. A hard
limit still applies during ordinary backtracking and independent recovery.

[Same-input comparisons](../../../../tests/integration/settlement/city-directions.test.ts)
use two single-street requests of ten buildings each, **not** the 18-owner
two-street block above. Each row preserves the road, local pin, area,
6.25 m pitch, 1.15 m sidewalks, style and counts. The only new constraint
is the 42 m limit. Each tangent is 221.77 m long; fractions still divide
by 259.31 m per side including both returns. The independent cold reader
checks clipped masonry, door openings, foundations and both pavement LODs;
a Havok crossing checks the opposing approaches.

| Seed, required share   | Gap limit | Largest gaps − / + (m) | Walls − / + (m) | Ground plates (m²) | Cold audit work |
| ---------------------- | --------- | ---------------------: | --------------: | -----------------: | --------------: |
| 729, 35%               | none      |          46.85 / 51.25 |  101.28 / 91.31 |           3,155.39 |         122,282 |
| 729, 35%               | 42 m      |          40.73 / 39.05 |   92.82 / 98.13 |           3,137.89 |         128,128 |
| 34921, 33%, transposed | none      |          38.76 / 51.55 |   93.36 / 85.68 |           2,822.43 |         120,490 |
| 34921, 33%, transposed | 42 m      |          41.29 / 28.83 |   87.87 / 87.69 |           2,762.68 |         124,272 |

The worst gap falls by over ten metres in both surveys. This redistributes
frontage rather than increasing total coverage: the transposed negative
side has a longer blank, and ground area decreases in both. The controls
reject an old reader, a bound just below the measured result and a valid
but unattainable 1 mm limit without publishing a partial district.
These are short mixed streets, not continuous downtown blocks.

Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/city-directions.test.ts -t 'maximum street-wall gap' --maxWorkers=1 --minWorkers=1`.

## Joining separately authorized urban corridors (opt-in `urbanrims@1.11.0`)

Two named districts can share a dry pedestrian connection without
converting one into an extension of the other or repainting a local road.
[The explicit installation](../../../../apps/client/composition/site/urban-seam.edition.ts)
combines the measured walking network with `built@1.2.0` under the
`urbanLinkCatalog` lock. This is not an update to Standard or an
interpretation of a previous request. The older 1.10 reader rejects this
new operation. No traffic, bridge, lane change, free-form curve or
after-the-fact terrain edit is inferred.

In a typed frontage request, two independently authorized groups may each
specify `"crossLink": [[4,-35],[18,-35]]`. This is a pair of station
centres in the same signed frame as their `publicLead` paths, not a
builder selection. The corresponding command uses
`urbanrims:crossLink(group, path)` in metres. Reversing either stroke
is immaterial. A grant from only one side, competing links in one
district, a gap between legal volumes, a mismatched orientation or a
clipped shoulder vetoes the operation. The editor can import and
preserve both strokes; no local editor control creates a second grant.

[The common reader](cross-link.ts) checks the two existing public mouths
and preserves their elevations, station ownership and ordinary routes.
This tranche takes one 10–128 station transverse per adjacent pair of
measured promenade districts. Both straight public axes must continue at
least five stations past the junctions. A cross-section and its one-cell
shoulders have to fit inside the effective grants, including a polygon
defined by a different co-located service. Water, exclusions, existing
pavement, excessive cut/fill or a grade over 5% on a hub-to-hub ramp
stop the operation. Only the interior stations are added, charged to
the existing street and planning budgets. Each side owns exactly its
own part of that strip. The local immutable reader authorizes the
inter-port join only at the two observed adjacent half-arms, never
globally by port name. Pavement, 120 mm flush edges and both walks follow
the actual ramp; the two end hubs and the neighboring plateaus remain
level. The usual independent indexed-contact reader rejects missing
walk labels and a lowered contact strip despite an intact visual road.

### Same-seed core and edge swap

[The recovered pair](images/urban-link.png) uses two **fresh** worlds
with the same seed 34921, terrain, two public outlets, U-shaped local
road, pinned house at [6,6] and light at [17,5]. Each has nine regional premises per
district: three houses of one storey, two apartment buildings, three
shops and one office. The Director assigns exact tall/low counts of
6/2, 5/1 and 12/3 storeys respectively to the last three services; the
runtime has **no** west/east or core/edge rule. Ordinary measured
selection may move lots and change their ground plates. A third control
with neither transverse grant preserves all 18 first-run buildings,
the local plan and the original approaches. Only 13 new street stations
appear between the two existing mouths, plus dry shoulder clearance.

| Tall grant | District | Ground plates (m²) | Non-roof plates (m²) | Floor / land | Highest floor slab (m) | Wall share − / + | Worst gap (m) |
| ---------- | -------- | -----------------: | -------------------: | -----------: | ---------------------: | ---------------: | ------------: |
| East       | West     |           2,486.17 |             3,924.18 |      0.05744 |                   7.60 |  29.70% / 32.14% |         51.27 |
| East       | East     |           2,511.95 |            15,662.08 |      0.22250 |                  41.80 |  27.58% / 31.53% |         71.10 |
| West       | West     |           2,516.67 |            15,598.40 |      0.22831 |                  41.80 |  33.29% / 29.25% |         77.24 |
| West       | East     |           2,523.69 |             3,972.57 |      0.05644 |                   7.60 |  27.58% / 31.71% |         53.97 |

[The independent check](../../../../tests/integration/settlement/street-link.ts)
sums indexed horizontal plates at every occupied level across actual
split pieces. It counts one winding of the foundation for a one-storey
house. The land denominators are the **entire** grants (68,320.31 m²
west; 70,390.63 m² east), not the developed patches. Heights refer to
the highest floor plate over its local foundation, not the roof.
Wall shares use each full promenade side including returns. Gaps
refer to the full straight tangent including empty ends. The core
has more floor area but wider empty gaps; this is **not** dense infill.

Both swaps cross the new 87.5 m link in a 550.28 m door-to-door walk
between the two apartment approaches. A single original 5×5 contact
window excludes the retained local U altogether. Each of 5,253 Havok
steps is checked against actual indexed pavement or door geometry,
with no reset in between. The 6.25 m transverse section has a 3.0875 m
central path, two 120 mm edges and two 1.46125 m walking strips.
Both LODs retain the material cuts at two page seams and a separate
land boundary. Cold audits use 229,326 / 233,934 work units under
unchanged ceilings. A transposed 14-building survey (729) also passes
with a 1.1774 m elevation difference across the route; the full
18-building transposition at 34921 still refuses the operation at
the existing budget rather than dropping a premise.

### Uncut physical index proof (urbanrims 1.12, opt-in)

[The new edition](../../../../apps/client/composition/site/urban-seam.edition.ts)
keeps the linked 1.11 Director operations, compact Buildings providers and
render format. It is not the default or a reinterpretation of published
Player examples. Each physical mesh remaps vertices for **one owner over all
its materials**. For a measured rigid, inset frontage on a single page,
the number of index corners (including the additional doorway quad) bounds
even an entirely solid owner with no shared vertices. At most 65,535 such
corners prove a two-byte contact index. Unknown or larger domains retain
four bytes. The [plot verifier](plots.ts) checks eligibility per address,
not per cached prototype. Render indices still cost four bytes. Split
foundations keep the original 32-bit [clipping reserve](page-seam.ts)
on each affected page. No page, work, search or owner limit changes.

For the same 34921 east-core survey above, a six-storey apartment and a
one-storey house on signed page [3,−3] previously reserved 1,581,784 B,
8,920 B over the 1,572,864 B stock allowance. Their measured conservative
charge is 1,529,044 B on **each** detail tier. The
[cold check](../../../../tests/integration/settlement/street-contact.ts)
recounts the indexed geometry. Both near owners actually use 16-bit
contact indices; reducing the measured contact allowance by one byte
rejects release. Across the 39 touched pages including halos the peak
total charge was 1,714,378 B near and 1,701,288 B far (3 MiB ceiling).
The latter includes a conservative contact estimate, not permission to
walk on far detail.

| Fresh request                  | East − / + gap (m) | West − / + gap (m) | Occupied frontage (m) | Ground plates (m²) | Audit work |
| ------------------------------ | -----------------: | -----------------: | --------------------: | -----------------: | ---------: |
| 1.11 · 18 premises, no gap cap |      49.04 / 71.10 |      51.27 / 50.29 |                314.10 |           4,998.13 |    229,326 |
| 1.12 · same 18, 50 m maximum   |      49.04 / 47.93 |      38.82 / 46.47 |                317.12 |           5,044.56 |    235,447 |
| 1.12 · 20, 50 m maximum        |      49.04 / 47.93 |      28.23 / 41.37 |                347.02 |           5,529.52 |    248,034 |

The first two requests preserve every role count and floor assignment,
the two local pins and both streets. **Regional addresses were not pinned**:
the planner can move them. The last request adds one eastern house and
one western shop. Gaps include the entire 228.99 m eastern and 215.60 m
western tangents per side, not only developed intervals. Full lengths
including returns are 254.05 and 240.65 m. This is still discontinuous
frontage, not dense downtown. In the last run a restored Havok walker
crossed from shop to apartment over the transverse in 5,600 grounded
steps (586.70 m). The 50 m requirement on 1.11 and a 49 m requirement
on the last 1.12 request both exhaust the bounded search; neither
silently removes a lot or proves global infeasibility. The old 1.11
control still reproduces the original native near/far hashes of a
single-owner area, a seam page and the transverse.

[Matched CPU plans](images/urban-contact.png) show the same nine eastern
premises before and after the 50 m constraint, **without** the two
additional infill requests. [Reproduction and scale](images/README.md#matched-physical-frontage-readback).

### More requested addresses, unchanged station clearance (1.12 only)

These comparisons are **new Director requests**, not the matched 18-building
figure above. Each pair keeps its seed, two local pins, floor schedule,
survey and complete two-street transfer. The regional addresses are not
pinned. At 34921 the second request adds a house on each arm and a shop on
the western arm (26% wall minimum per side, 50 m maximum gap). The 729
survey transposes the axes and moves the transfer to column −32. Its second
request adds three houses and one shop on each arm (25%, 55 m).

The four straight frontages total **889.18 m** (989.39 m including the
unbuilt turnarounds). Occupied length is measured from actual ground-floor
walls. End gaps are the eight outer openings. The mean includes them:
(889.18 − occupied) / (premises + 4), only after checking separated spans.
The spare column projects the longitudinal station spacing left after both
pads and one required 6.25 m station onto the street tangent. It excludes
wall inset and lateral drift; **it is not a buildable length**.

| Seed · premises | Occupied (m) | Ends (m) | Between walls (m) | Mean (m) | East worst − / + (m) | West worst − / + (m) | Spare (m) | Ground plates (m²) | Audit / 300k |
| --------------- | -----------: | -------: | ----------------: | -------: | -------------------: | -------------------: | --------: | -----------------: | -----------: |
| 34921 · 18      |       317.12 |   164.39 |            407.67 |    26.00 |        49.04 / 47.93 |        38.82 / 46.47 |    178.28 |           5,044.56 |      235,447 |
| 34921 · 21      |       356.70 |   127.37 |            405.11 |    21.30 |        49.04 / 47.93 |        26.90 / 45.45 |    129.08 |           5,621.16 |      249,568 |
| 729 · 14        |       250.78 |   262.93 |            375.47 |    35.47 |        48.20 / 85.80 |       56.53 / 115.15 |    208.95 |           4,000.57 |      204,932 |
| 729 · 22        |       356.78 |    78.61 |            453.79 |    20.48 |        48.46 / 54.05 |        29.73 / 44.99 |    159.82 |           5,442.35 |      244,544 |

At 729, formerly empty ends are now partly **between** buildings. Total
internal gaps increased, and the east negative-side maximum grew by
0.26 m. At 34921 the worst eastern gap did not move. Neither is continuous
downtown frontage.

After cold restore the [grounded walker](../../../../tests/integration/settlement/street-link.ts)
went from one apartment threshold to another (34921: 547.64 m, 5,228 steps)
and from a shop to an apartment (729: 511.11 m, 4,879 steps). These are
**paved travel distances**, not straight lines. Each walk crossed the
unchanged 87.5 m connector, whose steepest inter-hub grade was respectively
0.051% and 3.103%. Across 39 owner and halo pages per higher-count request,
[near / far peak charges](../../../../tests/integration/settlement/street-contact.ts)
were 1,714,378 / 1,701,288 B and 1,577,524 / 1,560,748 B (3 MiB cap). Only
the near contact grants movement.

```sh
SCENURGY_REPORT_SETTLEMENT=1 npx vitest run tests/integration/settlement/city-directions.test.ts -t 'additional approved frontage' --maxWorkers=1 --minWorkers=1
```

## Native footprint bands per frontage group (`urbanrims@1.13.0`, opt-in)

`urbanrims:footprint(group, minWidthMm, maxWidthMm, minDepthMm, maxDepthMm)`
sets one hard, inclusive interval per axis for **each** requested premise in
that group. Width runs parallel to the native façade. Depth is measured along
its approach direction. The indexed building body, including bays and roof
overhangs, counts. The grade reserve, street approach and sidewalk do not.
Nothing requires two groups in the same district to request the same interval,
storeys, purpose or palette. A conflicting exact type is not substituted.

The [body probe](massing.ts) observes the already charged compact native
exterior; a certified pad size or a missing observation cannot establish a
footprint. Its measured span is unchanged by rotating the frontage, advancing
the doorway or splitting the body between signed pages. The existing signed
reader uses that same exterior in both delivered tiers. Shared placement tries
other ordinary eligible stock/poses, under the same face and search budgets.
The independent verifier checks the original projection and measurements
before F11, and cold recovery binds both to the authenticated direct genesis
request. No extra owner, seam, surface mutation or retained amendment follows
from a dimension requirement.

Import [Sized frontage](../../../../apps/client/player/examples/README.md#import-a-street-with-two-building-widths)
through the existing editable Player preset file path. The
[portable-input test](../../../../tests/integration/player/urban-footprint.test.ts)
checks structured edits, the linked sketch, normal generation and cold
Continue. This does not migrate Standard or add a menu tool. It controls
selection of existing native designs, not arbitrary resizing of stock or
unrestricted downtown layout.

At seed 486201 both two-storey housing groups choose detached stock when the
width and depth are omitted. The two bands instead select two 10.17–10.50 m
wide by 9.89–9.92 m deep dwellings and two 20.38 × 15.93 m apartments.
Both 3-storey shops remain, as do the surveyed walk and exact lamp pin. The
test reconstructs the dimensions from indexed near and far pages in the real
oblique façade frames. It repeats with an impossible depth on a fixed house
and verifies no group writes. A transposed 918283 survey accepts seven
premises without the bands but exhausts the same page/search allowance when
the broader group must use apartments. It writes nothing; this is a resource
refusal, not a proof that such a neighbourhood cannot exist.
