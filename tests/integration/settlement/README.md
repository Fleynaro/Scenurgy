# River site, cottage and parcels integration tests

[Integration suite map](../README.md)

[Joint dry grade](site-joint-grade.test.ts) publishes two ordinary road
requirements between four pinned native Civic and Utilities objects under
one World command. It checks immutable older outcomes, physically usable
near/far alternate surfaces and one Havok round trip from a cold checkpoint.
Closing the detour or mandating the incompatible junction must leave World
untouched. Run `npm exec -- vitest run tests/integration/settlement/site-joint-grade.test.ts`.

[Mixed daylight](site-glazing.test.ts) publishes a two-storey Levels wing
with a separately furnished dressing table. After cold recovery, original
and rebased Babylon depth submissions must include the mirror but not
the window on their shared material page. A real signed 25-page window
independently checks both Havok owners, picks and nearest-opaque sight.
NullEngine observes depth submissions before shader compilation, not GPU
pixels, reflected images or a mobile performance measurement. Run
`npm exec -- vitest run tests/integration/settlement/site-glazing.test.ts tests/integration/settlement/site-signed-shadows.test.ts --maxWorkers=1 --minWorkers=1`.

[Private unit doors](unit-doors.test.ts) uses two static installed variants
of one two-storey wing. The same actor route climbs 18 steps, visits the
upper chest, stops at an opaque shutter or passes the open threshold, and
returns to the street. Near-detail Havok casts and opaque picks agree
from both sides. Cold far-detail verification inspects the transferred
faces without claiming a second physics activation. Includes a retained
counterexample: a non-solid jamb passed historical geometry-only checks.
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/unit-doors.test.ts --maxWorkers=1 --minWorkers=1`.
Neither state is a live unlock. The [CPU elevation](unit-door-section.ts)
plots the actual near-detail wall and shutter triangles with ray samples.
Run `SCENURGY_WRITE_DOOR_SECTION=1 npm exec -- vitest run tests/integration/settlement/unit-doors.test.ts -t "climbs, visits" --maxWorkers=1 --minWorkers=1` to regenerate it.

![Comparison of both restored contact states and their measured rays](unit-door-section.svg)

[Signed basin](signed-basin.test.ts) checks the distinction between a
local underground placement and [authority to replace a signed pad](../../../asset-packs/settlement/site/regions/README.md#local-stock-and-signed-substrate-authority).
The [two-order window](signed-basin.ts) uses independent in-process
worker transports and actual Havok contact admission. Run
`SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/signed-basin.test.ts --maxWorkers=1 --minWorkers=1`.
The optional 1.13 survey has one local lake, one channel and a traversable
cavern. The river and towpath continue into a signed 5 × 5 window 741.477 km
west; no intervening geometry is requested. The centred window contains
1,096 stems across four families and 148 near mineral shells. Peak measured
mesh plus solid input is 853,230 bytes per page, not process memory or a
mobile benchmark. All 40 interfaces are checked per tier (18 wet intervals).
The local gallery walk takes 332 native ticks. A **separately spawned**
walker crosses the signed road seam and returns in 158 uninterrupted ticks.
The same retained checkpoint remains unchanged.

[Detached dry cut](dry-pad-cut.test.ts) checks one strictly bare, flat
exterior candidate, not a commissioned remote chamber. The [measurement](../../../asset-packs/settlement/builders/site/dry-pad-cut.ts)
uses the actual 1.13 ground packet and a separately verified local offer.
The same four orientations at two native detail tiers permit 2,768
combined Havok ticks in and out. This isolated test filters face
ordinals itself. The live page, survey, ownership and checkpoint
remain unchanged. Run
`npm exec -- vitest run tests/integration/settlement/dry-pad-cut.test.ts --maxWorkers=1 --minWorkers=1`.

[Signed excavation review](excavation-review.test.ts) reopens one
separately authorized dry page at (223579, −30467) on the original
carrier. A west-facing abstract role resolves to the installed cavern.
A single in-process Worker transfer (16,128 bytes) is verified afresh
after cold recovery and reversed pack registration. Both near and far
retain the same 112 outside faces and replace exactly 16. Native walks
descend and return in 692 combined ticks, one independent walk per tier.
Draw and solid input is 90,706 / 51,394 bytes respectively, not RSS or
mobile performance. Adverse controls cover scope drift, a second owner,
a wet outlet, changed Worker colours, invalid replay data and a writer
fence. Neither a live terrain edit nor a published remote chamber results.
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/excavation-review.test.ts --maxWorkers=1 --minWorkers=1`.

[Detached neighbour crossing](excavation-seam.ts) extends this review
from a second, unmodified signed page. The original dry collar stays
intact: neither cut touches a page edge. At (−163841, 64073) facing east
(4.5 m pitch) and (220653, −58274) facing north (4.25 m), the cold run
reverses pack registration and page order. Two 16,128-byte transfers
suffice per run. Independent visible and solid strips verify 1 m of
width, 1.8 m of headroom and 1 m of reach on either side. Each native
walk crosses the seam, descends under a rock ceiling and returns to
the original neighbour without a reset (612 / 578 ticks per tier).
The far check reuses the authoritative ground, not another live lease.
Removing 16 neighbour triangles without moving vertices rejects either
stream independently; missing contact also blocks Havok at tick 43 / 41.
These are detached probes, not a multi-page excavation, a terrain write
or a persistent remote portal. The same command above runs both cases.

[Graded oblique streets](oblique-bank.test.ts) commission two mixed districts
against separate river surveys on the optional urbanrims 1.9 edition
(habitat 1.9). The [independent census](oblique-escrow.ts) removes only the
signed commission, reconstructs all closed foundation pads and compares the
same 1,600 stations per view. The [apron and bank reader](oblique-walk.ts)
finds a complete sloping pad inside each native contact lease and derives
the route from its actual access quads, oblique pavement and shared bend edges.
Each near-tier Havok journey starts on the building approach, traverses the
curved turn into the transverse street, and returns without a reset. The far
tier must present the same path, bearing heights and water surfaces. It is
not a second live physics scene.

| Effective bearing | Owners | Original relief under selected pad | Max cut / fill | Native round trip | Steps | Dry hillside hits outside grade | Peak page bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 37 : −7 | 6 | 0.786 m | 2.197 / 0.976 m | 260.07 m | 2,496 | 38 | 796,984 |
| 35 : 6 | 8 | 2.304 m | 1.620 / 1.805 m | 332.35 m | 3,196 | 39 | 1,050,518 |

Peak counts packet, display keys and prepared solid input, not process memory.
Water material buffers and part assignments on five signed pages in each
view match the original survey. Rays at interior wet stations miss at the
waterline. The original hills remain uneven outside the permitted earthwork;
the street and its finished pads **are level**. The adverse controls first
solve fresh bare surveys with `relief: 40`. Transplanting these same parcels at
the new road datum would require up to 7.90 / 26.66 m of work under the two
chosen pads, above their 3 m allowance. Both candidate layouts fail readback;
this is not a blanket rejection of high relief or proof that no other layout
fits. Run
`SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/oblique-bank.test.ts --minWorkers=1 --maxWorkers=1`.

[Metric rifts](metric-rift.test.ts) exercises a failing wide-survey throat
and a folded crest, freezes an old lock and compares both directed cold
Worlds with independently admitted wider controls. The [native route](rift-walk.ts)
crosses the actual neighbouring page, survey pad and both underground
shelves without a reset, then returns. One missing exterior owner must
stop window admission. The separate coarse control is **not** a live
lease. See [profiles and measured spans](../../../asset-packs/settlement/builders/site/descent/README.md#metric-interior-shoulders).
Run `npm exec -- vitest run tests/integration/settlement/metric-rift.test.ts --maxWorkers=1 --minWorkers=1`.

[Phased descents](phase-rift.test.ts) add east and south exterior crossings.
The old near owner lacks usable support on a narrow uphill strip.
[Independent triangle cuts](rift-stripe.ts) compare the physical normals
and recovered grades at each affected detail. The live near and isolated
far walks both return to signed land. See
[measured grades and budgets](../../../asset-packs/settlement/builders/site/descent/README.md#keeping-graded-strips-clear-of-lattice-ties).
Run `npm exec -- vitest run tests/integration/settlement/phase-rift.test.ts --maxWorkers=1 --minWorkers=1`.

[Watershed descents](watershed-rift.test.ts) combine the optional Habitat
1.18 and Rift 1.4 providers under two exact test installations. From the
signed neighbour, the capsule follows a dry painted path (+1.405 m west
or −1.669 m north, measured towards the cave), descends 4.375 or 5 m,
then retraces its steps. The adjacent river stays separate. Restored
near-contact worlds must pass in both 25-page delivery orders; removing
the approach page invalidates coverage. Short native rays check all four
trail hubs and the signed landing, independently of optical `path` picks
on the four retained hubs. Stacked underground floors and vaults must
agree in both queries at the same XZ. This is real headless Havok, not
a Player preset, a Routes bridge or a live far-detail collision lease.
Run `npm exec -- vitest run tests/integration/settlement/watershed-rift.test.ts --maxWorkers=1 --minWorkers=1`.

[Lower-saddle courses](valley.test.ts) exercise only optional Habitat
1.19. With no paint, two restored 31×31 surveys choose lower uncut terrain
at west row 90,266 (seed 428379: transverse 18 → 22, 4.384 m lower) and
north row 90,206 (193571: 16 → 18, 3.751 m lower). Those are terrain
differences, **not a water drop**. The first distant pages took 169 and
164 field samples including their 144-station halo grids. Each independent
25-page read in both orders checks the indexed near/far joins, optical
classification and real headless near Havok support. The previous survey,
ports and protected road strip must survive unchanged; removing a wet
link face while preserving the station stamps must fail. This is not a
Player example or a whole-watershed navigation test.
Run `npm exec -- vitest run tests/integration/settlement/valley.test.ts --maxWorkers=1 --minWorkers=1`.

[Dry understory](thicket.test.ts) compares the exact 1.17 and optional
1.18 editions on two [signed watersheds](watershed.ts) and a retained
lake with independently requested rock and forest patches. Run
`SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/thicket.test.ts --minWorkers=1 --maxWorkers=1`.

| Seed | Field | Dry shrubs | Clipped >2 cm before, near/far | Lowest sampled leaf after, near/far |
| --- | --- | ---: | ---: | ---: |
| 655199 | west river, 3.375 m pitch | 44 | 11 / 17 | 166 / 88 mm |
| 734989 | north river, 5.125 m pitch | 58 | 6 / 7 | 69 / 12 mm |
| 971033 | local lake, 3.81 m pitch | 15 | 11 / 11 | 189 / 98 mm |

The [independent read](brush-read.ts) checks indexed vertices and face
centres against adjacent terrain, recurrence of the collar at both
tiers, and 2,373 actual blade-to-cane or cane-to-stock intersections.
All three measured cohorts had zero sampled clipping after fitting.
Each remote window covers 25 signed pages at 137,729 stations along an
outlet. They include a separate road and reject edits outside the free
shrub ranges by packet digest. The highest remote packet including
native input was 607,504 bytes, with no extra draw packet bytes.
The [local probe](brush-probes.ts) confirms optical identity, 17 Havok
hits on the supporting cane and three physical misses on its formerly
buried leaf. A 40 m pin conflict retains old stock, not guaranteed
visibility. Split half-lines and reserved banks are outside this proof.

[Signed river bends](signed-bends.test.ts) reproduces the formerly low
dry corner on opposite owner axes at 4.5 m and 7.25 m pitch. The
[native receiver](bend-window.ts) reads two independent 5×5 windows per
edition, in opposite arrival orders. It checks all shared sides at both
detail levels, archived 1.15 geometry, separate water digests, and both
owners' indexed triangles against native contacts. Each cold World also
checks an opaque but non-rigid water surface. The [sections](../../../asset-packs/settlement/site/README.md#freeboard-around-signed-bends)
use the 193 indexed samples per profile printed by
`SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/signed-bends.test.ts --minWorkers=1 --maxWorkers=1`.
The old seam corners stood 0.659 m and 1.034 m below the channel; both now
clear it by 70 mm. The highest draw + contact packet in these checks stayed
at 393,440 bytes. These are local measurements, not mobile results.

[Independent road and river envelopes](river-escrow.test.ts) repeat the
193-point section on two further cold windows. The road and stream both
leave the same survey edge. Over 1,296 sampled stations per case the
independent wet-neighbour check found 61 and 47 elevations to correct.

| Seed | Axis | Pitch | Flush dry area, 1.16 → 1.17 | Road pages | Road / open-water probes | Peak bytes |
| --- | --- | --- | --- | --- | --- | --- |
| 496861 | −X | 4.25 m | 19.183 → 0 m² | 8 | 123 / 51 | 411,350 |
| 499609 | −Z | 5.25 m | 6.271 → 0 m² | 5 | 85 / 49 | 577,506 |

Area counts only projected `bank` faces exactly at the channel elevation,
not the whole shore. The tested dry corners now stand 70 mm above it.
Both mesh tiers keep the water buffers and every road page byte-identical;
the peak draw + contact input also stays unchanged. Native contact is
checked on the shared solid, not inferred from optical water. Overlapping
controls (496887, 498903) retain both full windows, including the known
low corner. A separately commissioned street also retains its prior grade.
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/river-escrow.test.ts --minWorkers=1 --maxWorkers=1`
for the local readings. No GPU or mobile memory measurement is implied.

[Clipped riverbank rocks](bank-mineral.test.ts) exercise both river axes,
a protected cave, jagged wet and road collars, and two remote windows.
[The receiver](bank-read.ts) checks directed shells, matching contact
triangles, projected wet separation, visible Havok hits and exact primary
LOD equality. [CPU sections, charges and limits](../../../asset-packs/settlement/builders/site/README.md#rock-contact-beside-clipped-water).
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/bank-mineral.test.ts --minWorkers=1 --maxWorkers=1`.

[Dry blade seats](alpine-slope.test.ts) check two cold uplands, a
road and reservation control, and independently rebuilt river pages.
The [actual indexed readback](blade-read.ts) measures the two endpoints
and midpoint of each grass root edge without querying the builder.
[CPU section, budgets and known residuals](../../../asset-packs/settlement/builders/site/README.md#grass-roots-on-dry-slopes).
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/alpine-slope.test.ts --maxWorkers=1 --minWorkers=1`.

[Fitted rock checks](mineral-bed.test.ts) hold 1.12 and 1.13 against
[independent rays and shear recovery](mineral-read.ts), paired native
contacts and distant neighbouring supports. Run
`npm exec -- vitest run tests/integration/settlement/mineral-bed.test.ts --maxWorkers=1 --minWorkers=1`.
[Coverage and limits](../../../asset-packs/settlement/builders/site/README.md#measured-mineral-beds).

[Dry runnels](runnel.test.ts) compare two real 1.11/1.12 cold surfaces
with [independent triangle measurements](runnel-read.ts), Havok resets,
a two-way bridge walk and a [25-page window](runnel-window.ts). The
[cave control](contour.test.ts) checks the same route under both surface
refinements. Run `npm exec -- vitest run tests/integration/settlement/runnel.test.ts tests/integration/settlement/contour.test.ts --maxWorkers=1 --minWorkers=1`.
See [limits and the matched frame](../../../asset-packs/settlement/builders/site/README.md#dry-cliff-runnels).

[Directional growth](shoulder.test.ts) compares the previous exact
canopy with the [new dry fan](../../../asset-packs/settlement/builders/site/README.md#directional-growth-on-dry-slopes).
[Transferred faces](shoulder-read.ts) and [Babylon picks](shoulder-pick.ts)
check actual skirt height, orientation and ownership on both tiers.
[Hard sinks](shoulder-guard.test.ts) distinguish a recovered pin from an
unresolved intrusion and reject mismatched assessment seals.
[Signed CPU controls](shoulder-cost.test.ts) pin 72 actual page outputs
on two other watersheds, with [optional timing](../../../asset-packs/settlement/builders/site/README.md#signed-canopy-cpu-audit).

[Hillside growth](slope.test.ts) checks lake and river canopies against the
[actual indexed surface](slope-evidence.ts), including both [far river
windows](slope-range.ts). [Steep dry controls](slope-guard.test.ts) require a
measured refusal before commit. [Exact paired images and limits](../../../asset-packs/settlement/builders/site/README.md#measured-uphill-crowns).

[Daylight traverses](through.test.ts) test 144 isolated sections per edition and three
cold signed sites. The [rim check](through-rim.ts) measures both drawing
schedules against the adjacent terrain and the [native walk](through-walk.ts)
returns after a non-cardinal, daylight-to-daylight passage.
[Daylight approaches](portals.test.ts) also check two exterior leases and
the [optional lateral bay](../../../asset-packs/settlement/builders/site/through/README.md#asymmetric-chamber-with-a-side-walk).
A lowered side ceiling fails even when the main path remains open.

[Reciprocal far road seam](site-regional-seam.test.ts) checks two neighboring
signed terrain pages, one owned dry road, independently rebased opposing
receipts, actual road and soil Havok probes, and portable advisory support
on one and two Worker realms with an injected refusal. It retains the
original journal and authorizing claim through both cold reads. A second
case verifies two real separately approved terminal owners. Their holds
remain unchanged; reversed authoring orders and one/two workers preserve
native geometry while actual physics distinguishes both road bodies. A third
case issues two **different** sub-cell reservation obligations and rejects
a conflicting larger grant. Its matching physical owners each consume only
their own observed reservation and independently recover the native
owner pair and terminal through the ordinary journal.

[Far regional selection](site-regional-selection.test.ts) checks an abstract
housing scope on two unpainted distant region pairs, cold opposite arrivals,
an altered original Worker packet and a real competing held rectangle. The
alternate uses the same ordinary claim, native road and reachable dwelling
publications and verifies that an independent old hold and the old terrain
remain unchanged.

[Independent channel grades](incised-karst.test.ts) check the same dry
footprints and all displayed exterior triangles before and after a
1.2 installation. [Cold rays](incision-path.ts) measure half-stride
elevations and overhead clearance on the real axes. A concealed ridge
and a low roof are refused. See the [construction and actual capture](../../../asset-packs/settlement/builders/site/incision/README.md).

[Eroded dry sections](eroded-karst.test.ts) compare two independently
restored network editions at two pitches and all three isolated tiers.
The [native walk](karst-walk.ts) reaches every terminal and returns to
unmodified terrain. A swapped rib and a wet support are refused. See the
[matching camera views](../../../asset-packs/settlement/builders/site/README.md#eroded-ribs-on-the-same-cut).

[Dry contour checks](contour.test.ts) compare two [cold worker surveys](forest-work.ts)
and a nine-block signed window. The [independent readback](contour-measure.ts)
checks exposed edges, contact faces, rooted offsets and both LODs. A cave
return walk and a crossing guard unrelated surfaces. See the
[paired Babylon views](../../../asset-packs/settlement/builders/site/README.md#dry-saddle-contours).

[Near foliage](plumes.test.ts) compares two cold terrain installations,
including old mesh bytes, transfers, dereferenced native triangles and
paired optical gaps and occupied rays for four growth habits. See the
[paired Babylon views](../../../asset-packs/settlement/builders/site/README.md#open-woodland-sprays).

[Graded cascades](spill.test.ts) compare the 1.5 and 1.6 installations on
the same cold river, including a narrow cave walk and bridge controls.
The [independent mesh check](spill-measure.ts) cancels oriented wet edges,
compares dry bytes, samples the real profile and checks optical hits against
Havok misses. See the [paired captures](../../../asset-packs/settlement/builders/site/README.md#graded-cascades).

[Modular wing services](wing-services.test.ts) commissions an abstract interior,
a desk, a paired seat and freestanding storage from three independent packs. It
proves the road seam and stair route, reopens both detail tiers from a cold World,
and checks nested contact, changed floor policies, physical tampering and the
atomic rejection of an unsupported floor count. The stock sweep varies parcel
pitch, finishes and seed across all ten linked furnishing and prop builders.

[Room station tests](room-stations.test.ts) reconstruct 256 different connectivity demands
from a known embeddable lattice and measure the fully connected 15-room variant.
The tests separate the shared probe budget from an independent local search ceiling,
and validate scoped admission and historical cardinality. See the [installed
geometry checks](../player/p20-circulation.test.ts) for cold and tamper evidence.

[Under-specified retail activity](site-activity-composition.test.ts) asks for trade
without naming a role. An independently registered rule and directed service
contract link the existing Buildings and Vehicles factories. A surveyed footprint
restriction exhausts the preferred railway candidate and the ordinary planner
tries a road alternative. The test reopens both outputs under reversed installation
order and submits their attributed near and far buffers to the production Babylon
upload path in a headless scene. The original shipped catalog still serves trade
without the extra obligation. This verifies placement and service proximity, not
cargo transfer, loaded vehicle dynamics or pixels on a physical device.

[Civic service holdout](site-civic-composition.test.ts) combines a scope-wide
gathering goal with one named assembly, an exact point, an individual finish
and a hard floor count. The ordinary rules and a separately registered civic
policy choose a rest point and public passenger stock. In the same commission
a hard no-rail ceiling replaces a tram with a bus; an independent seed, pitch
and pin repeat the road variant. After recovery with reversed installation
order, indexed slab heights, rail gauge and bus paving distinguish the
results at both details. Forbidding every rest supplier refuses the entire
command without publishing a revision, event batch or receipt. The transit
stock is stationary; proximity does not certify a route or working service.

[Anonymous mooring holdout](site-anonymous-mooring.test.ts) asks for a
mooring without naming a boat, location or water feature. The linked
watershed and stock providers prepare a pocket only inside a window where
the director did not prescribe water. A painted wet window needs no new
pocket; a completely dry commission refuses without events or a receipt.
A transposed survey varies seed, pitch, and period. Both recovered detail
tiers independently measure indexed water at the hull, dry ground at the
approach and a preserved ridge. This is stationary geometry, not proof of
navigation, buoyancy or active cargo service.

[Unpainted far frontier](site-unpainted-frontier.test.ts) restores two ordinary
Standard Worlds and checks opposite signed edges with real worker transfers
and Havok contact. Reversing delivery preserves the actual terrain mesh;
loading a complete native window outside the authored corridor does not add
streets or buildings, and the detached road reader refuses a retargeted mouth.
The [regional policy proposal](../../../asset-packs/settlement/site/regions/README.md#unpainted-exterior-present-boundary-and-proposed-policy)
defines the next positive gate without changing the current writer.

[Detached regional discovery](site-regional-discovery.test.ts) restores two
ordinary rivers with no requested road. It tests an exact entrance and an
autonomously chosen opposite-bank continuation a million stations away, checks
both cold page orders, and walks the candidate stock with Havok both ways.
Forbidden, preserved, closed, over-grade and budget-limited trials refuse.
The same Standard river pages and journal remain road-free and unchanged:
the test does not enable discovery in the public writer or player.

[Held dry bearing](site-regional-bearing.test.ts) starts with two unpainted far
region pairs, reverses the canonical edge input and recovers both approved
holds cold. The existing Workers supply their actual retained ground only;
the Routes provider produces distinct near/far indexed strip candidates.
Havok probes their real collision on both sides of each exact local seam.
A modified transferred vertex is rejected, and an independently held
sloping terrain requires earthworks. No strip or building is bound.

[Owned held frontage](site-held-frontage.test.ts) publishes one real native
road on an unpainted flat World and two retained signed terrain pages.
One atomic World event batch binds the road, its measured side port and the
exact used footprint. Cold reconstruction verifies both display tiers and
the shared collider. An unreviewed payload, a duplicated use, and an actual
changed source face cannot create another owner.

[Owned far pavement](site-far-pavement.test.ts) checks a real dry
opening 6,392 km from the original survey. It seals both indexed path
halves, checks exact World millimetres after two actual native window
rebases, and rejects an altered signed transfer, a different outlet
and fractional/off-window inputs. Only 30 distinct pages serve the
two far windows. The original signed Terrain carrier and cold archive
are unchanged; this is not a new regional road write.

[Connected feeder and street](site-connector.test.ts) verifies an initially
missing dry outlet and a necessarily wider signed district under independent
grants. Neither an extension nor a few measured plots can replace a permit.
The erased-cover controls measure all six field words independently with
fixed heights, compare distinct prior surveys with identical paved surfaces,
and require exact restoration of a house, its approach and a named forest.
The [archived avenue](../assets/site-avenue.test.ts) still uses its separate
installation, checkpoint and no-feeder reader.
[Commissioning and recovery](site-connector-world.test.ts) passes the same
[goals](connector-goal.ts) through the actual World coordinator, which
derives new terrain words. The optional installation must survive a reversed
provider order. A refused proposal leaves the journal unchanged and the
identity retryable: a save is blocked until the same writer accepts the
same command and records exactly one batch and receipt.

[Signed street installation](site-avenue-installation.test.ts) links measured
courses, named crossings, regional fields and signed street planning in either
registration order. The chamber and branching passage variants add distinct
locked stock. Each test opens an empty, exact World recipient without a
request; it checks no combined solve, native passage or new player deployment.

[Building provider linkage](site-avenue-retail.test.ts) adds the public building
pack alone to the chamber variant. It follows an abstract retail use to its exact
constructor and verification binding, and checks metric reservation sizes on
both sides of the signed frontage span limit. A matching descriptor is not a
built shop, a route, or proof of admissible terrain.

[Resident sight](site-sight-cut.test.ts) probes two [real uploads](site-sight-cut.ts)
of the same wet survey one metre apart. Only the first joins its neighbours.
With and without raster subdivision it compares the current index stream,
Babylon picks and two semantic ranges through repeated joins, parks, a
replacement and exits. Havok must continue to hit the original survey.
Run `npm exec vitest run tests/integration/settlement/site-sight-cut.test.ts`.
This checks bound geometry, not device rendering or a complete walking session.

[Installed regional fields](site-strata.test.ts) binds the same live polygon through the typed coordinator, real worker transfers, geometry and cold journal. The tests isolate a direct point, a coarse mark, a forbidden roadway, conflicting shoulders, old catalogs and a wider but physically valid altered recipe.

[Sampled field specificity](zone-fields.test.ts) compares a separate set-inclusion oracle on 192 arrangements at non-integral pitches. Concave, moved, equal and partly overlapping polygons exercise per-channel direct exceptions and deterministic conflict ownership. This checks projection, not an installed planner.

[Named bridge World admission](site-reach-world.test.ts) sends two demanded
crossings over one river through the production planner and geometry worker.
After cold recovery with reversed provider registration, two physically isolated
door-to-door trips in each orientation use the assigned deck in both directions.
Controls move just one deck, split the only legal channel, share a legacy route,
swap compact choices, or widen a valid mask under an unchanged typed receipt.

[Grouped fork controls](site-fork.test.ts) give two homes a common road gate
and require two different bridges to a shop and a depot. Both masks also cover
a walkable third span on another river. After cold recovery at three rotated
survey pitches, independent dry-road floods assign each trip and a Havok
capsule makes each return journey over its assigned deck. Controls permute
declarations, expand the group by hand, change valid deck and user pairs
under the original receipt, and distinguish two hard conflicts from low work.

[Signed through walks](site-through.test.ts) combine two automatic dry
approaches with a named crossing. At two scales on different axes, an
independently reopened 25-page window supports a single capsule from one
outlying doorstep apron, across both seams and the assigned deck, to the
opposite apron and back. No road is painted. The original local assignment
can change only at new dry stations. A wet but walkable route cannot certify
a dry extension, and a wider grant cannot replace the original survey ticket.

[Directed crossing allocation](site-directed-reach.test.ts) compares a
course requiring the longer trip with the same two wide territories without
that journey, plus an explicitly constrained reference. It checks native
motion over the actual selected span at creation and recovery, reversed vertex
indexes, bent routes, disjoint obligations, stale proposals, and all
possible straight intervals within 72 directed switchback slices. The
worker search mask is not a substitute for the original saved grant.

[Bridge to workshop](site-bridge-venue.test.ts) links one advanced service
to a bent walk across a named deck. In one held-out district, the shortest
path uses the right deck but cuts a corner; in another it uses the wrong
deck. The independent [native host](promenade-session.ts) measures the
entrance-to-entrance route on publication and recovery. Only then does the
test walk the reopened geometry, cross the actual sill, sight and collide
with the worktop, return, and walk the competing span in the same frame.
Assigning the deck elsewhere or replacing an entrance with a connected
light cannot publish. This is an explicit four-pack installation, not a
default player edition or a contract for automatic indoor navigation.

Ground survey, frontage, paving, geometry readback and atomic river/named-cottage proofs. The two-bank crossing has a separate folder; it is not required to validate the cottage.

**Representative test:** [semantic-river-site.test.ts](semantic-river-site.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/settlement`.

[Mixed district holdouts](site-holdout.test.ts) explicitly link the district, building and transport providers. Four recorded seeds exercise rotated cells and polygon corners, typed counts including a named member, road versus rail freight, an authored road course and a generated river with a scoped crossing. The oracle reconstructs every occupied cell and the street route between the named entrances. It checks cold replay, a distinct ordering of equivalent inputs and consumers of the same checkpoint with one changed service. Unsupported scope and exhausted work are not evidence of inconsistent requirements. A refused command keeps its retry fence until authorized cancellation; neither cancellation nor reuse of an already satisfied service adds a physical revision. Run `npm exec vitest run tests/integration/settlement/site-holdout.test.ts`.

[Access policy checks](access-policy.test.ts) run the settlement pack’s declarative rules through the shared logical session. They do not use a river, a named recipe, or a physical builder as a shortcut for evidence.

[Building frontage controls](building-frontage-policy.test.ts) distinguish a parcel's
assigned building and a building's assigned entrance from independently measured support
and geometry. A coastal lodge and an inland workshop run the same policy/lock.

[Painted placement](painted-placement.test.ts) uses one admitted scalar predicate and two
different frames/roles with real geometric alternatives: moving paint changes the chosen
pose, while a hard footprint requirement overrides a conflicting preference.

[Detail frontier](detail-frontier.test.ts) passes actual checked paving, cottage and terrain opening geometry through the public residency handoff. A rejected width holds the exterior support. A pending opening holds an actual Havok capsule at the exterior coverage boundary. An incompatible request supersedes the delayed load. Once a new request verifies the join, the same capsule pose advances in fixed increments into the cottage or rock opening over both retained contact meshes. The exterior lease is released after the capsule clears the seam.

[Site geometry](site-spatial.test.ts) checks supported spans, quarter-turns, whole-cell masks, lakes, flowing channels, fixed heights and route backtracking, including 120 deterministic seed/scale/shape variants and altered evidence.

[Signed tributary](site-tributary.test.ts) installs a finite, explicitly permitted
confluence, exercises World admission, a fresh reversed-order installation
and [worker transport](tributary-worker.ts), and rejects wrong pins, occupied
or downhill proposals. [Cold frames](tributary-fixture.ts) include transposed
and two disjoint metric controls. The [native fixture](site-tributary-native.test.ts)
loads a full 5×5 signed window in an actual Havok scene. It rejects tampered
wet midpoints, independently intersects [the indexed banks](tributary-earth.ts)
and checks live support within 4 mm, including ties **only** between real
incident owners. [Face inventory](tributary-bakes.ts) proves the oriented
triangle multiset survives the [separate bank cooks](../../../apps/client/rendering/site/README.md#bank-contacts-at-a-signed-spring)
and checks the exact contact reservation. These are static signed contours
and support probes, not a discharge simulation or traversal certificate.

[Site reservations](site-reservations.test.ts) check transformed physical stock limits on both render levels, the access obligations of passive and operating roles, and alternative dry bearings with exact hard heights. [Native exploration](site-exploration.test.ts) walks recovered approaches in both directions at several pitches, including alongside a pinned four-metre ledge.

[Retained obligations](retained-obligations.test.ts) go through the installed catalog. Compare an observation with an activated service and a ceiling over the same physical assets. The saved ceiling must still exclude a second supplier that would otherwise fit.

[Signed street walks](site-regional-interlock.test.ts) reopen two far and two
nearer dwelling districts. The player walks from the street to the actual
apron, meets a closed door, and returns without a second spawn. Two of the
walks cross between independently prepared blocks. A shortened street corner
must not displace the previous walkable window. These checks exercise physical
access to the door, not entry into a furnished interior.

[Site excavation](site-cavern.test.ts) exercises the optional subterranean goal,
a three-way cycle, refusal on water and invalid joints, deterministic three-tier
face and occlusion checks, and 140 reservation probes at seven pitches. Real
transfers from a restored World feed native capsule sweeps, upward roof and
downward support rays. The [native walk](gallery-walk.ts) additionally
follows the stock player's actual support/transition checks from the allotted
exterior road or ground station into each passage and back. The caller uses
no substitute ground collider.

[Two-river freight district](site-holdout-transit.test.ts) feeds unpinned
factory, road and rail freight, and underground service demands through the
installed World registry, cold recovery and the [worker transfer harness](../assets/site-transport.ts).
One actual native walker visits all three distinct forecourts, traverses
both named waterways, descends below the assigned vault, and returns via
the authored road. The rail and lorry are stationary access destinations,
not a train simulation or a claim of drivable road capacity. Reducing the
freight limit to one must not create even a partial durable district.

The original inputs and full return walks run under their released `abaeac00`
catalog. On a different terrain implementation, a road through the survey
and three connections among freight roles need not touch. In the `5d986077`
edition, seed 1794011393 had all three trips and the entire 35-step service
course, but neither end reached a role. The active tests use the **same**
seeds and bends, adding a terminal light at either end with one permitted
approach each. Hard connections bind those terminals to the rail stop and
cavern. The return walk checks every surveyed road station in order and
sees both real lamp shafts. Submerging a terminal must leave the World
unchanged. This expresses access with existing predicates; there is no
general obligation to use a named painted course by default.

[Packed workrooms](site-packed-venue.test.ts) compares counted desks to
occupied cells measured from both indexed representations. One command
requires a separate tree density, a complete wet cut, an actual approach
and an interior. A cold Havok walk crosses the deck, enters and returns.
The controls include an old receipt with four desks in three cells, a pinned
seat pulling one desk across two cells, an impossible aisle, an exhausted
probe account, and an independently re-digested widening of the area bounds.

[District workroom holdout](site-packed-district.test.ts) starts with a 5 × 3
clearing, intersects an L-shaped wing with a smaller rectangle, then narrows a
population's coverage to exactly three of the four eligible cells. The two
named members take two cells and one cell respectively. The oracle projects
each indexed worktop triangle onto the survey after cold reopening, testing
positive overlap at both details. It repeats with transposed axes, a different
pitch and reversed declarations. Asking for two cells exhausts the search
without a World revision. These are area checks, not a collision or walk test.

[Wet-country footpaths](site-wet-traverse.test.ts) explicitly link the
woodland, district and named-crossing providers. A single trip must cross
both streams. Three cold scenes vary the pitch, relief, reach and outlets.
The [independent walk](site-footpath.ts) also powers the freight test above:
it reconstructs a route from occupied tiles, spawns once on real Havok
geometry and walks the entire route including the return. Here the controller
travels slightly off centre, climbs graded approaches, stops at a real rail
on each span and checks the sight lines from eye height. Worker transfers
and native/optical probes do not measure GPU frame time or guarantee that
the optional installation is enabled in the player.

[Watershed relief](site-habitat.test.ts) checks 96 held-out wet landscapes
and their signed continuations, independent cold binding to the installed
surface, transposed narrow passages with exact pinned cover, actual native
pedestrian traversal in both directions and opposite steep-ledge refusals.

[Woodland cover](site-woodland.test.ts) checks all six growth habits at
three scales and three tiers, signed component IDs, optical hits and native
misses, malformed growth, high address words, indexed bank colours and
normals across a retained seam, and transfer plus contact bounds in four
saturated 8×8 planting fields.
[Branching evergreens](site-evergreen.test.ts) independently slice the
opaque triangles from four views, integrate signed primary volumes,
check real trunk and foliage rays, and compare transfer charge,
attribution and the unchanged non-leaf schedules
of the original and opt-in riparian profiles. Both reopen from a cold
journal under a fresh installation and must reject the other profile.
The [older basin](site-basin-edition.test.ts) retains its own lock and both
exact recovered mesh digests, even when woodland is available.

The [joint survey](joint-survey.ts) drives a fresh, seven-supplier command,
then reopens it with the supplier order reversed. On that one checkpoint the
[street test](site-regional-interlock.test.ts) walks an outer signed frontage
up to an actual door and back. A separate [local journey](gallery-walk.ts)
crosses the shared deck, descends the gallery and returns. Removing the wet
station must cut access from every assigned home. These are two walks, not
a claim of one continuous pedestrian path to the remote district.
[Partial failures](site-joint-survey.test.ts) check the older survey grant,
a working compact control and four mutations. No unresolved case may publish
a partial map. Exhaustion of bounded search is not proof of infeasibility.

[Named river reaches](site-reaches.test.ts) splits two trips with hard road
exclusions while both cross one actual watercourse. It replays transposed
surveys, changes only one reach and exercises a painted deck that the flexible
demand must release for a constrained sibling. Missing bearings, exchanged
users, overlap at only a dry landing and unsolicited identities are negatives.
Two native round trips use the [shared pedestrian harness](site-footpath.ts)
to inspect each real residential apron and the visible and physical deck.
Run `npx vitest run tests/integration/settlement/site-reaches.test.ts`.

[Old Weir](site-weir-audit.test.ts) is an independent positive control for
[the older Twin Cut edition](../spatial/twin-cut-baseline.test.ts). Its
[frozen input](weir-fixture.ts) (seed 40581763; SHA-256
`d753698a1b605f33f7b7eaeedc72411e92ecf27ffe2657ac1d4ecd3c2e1735a2` before
formatting) asks for two signed districts and a named crossing between local
roles, **not** a hard all-premises service obligation. After worker transfer
and a cold open with reversed provider order, dry floods check both inferred
outlets, four different signed pages and both optional members. A single
named span joins the two sides. The audit cuts the two rims, both dry
bearings and the wet hop separately. This measures station connectivity,
not a new authorization, exterior branch, native walk or player deployment.

[Long Ferry](site-long-ferry.test.ts) uses the same older installation on an
independent [36×36 survey](ferry-fixture.ts) at 9.25 m pitch (seed 81793051).
One worker assignment and cold read with reversed registration give nine
premises on distinct signed pages in three disjoint districts. The [independent
station check](ferry-measure.ts) reaches every frontage from both local
entrances, crossing banks only by the designated complete span. Cutting each
rim, the unzoned gap between the two western districts or the deck loses
different destinations. This is observed connectivity, not a hard service
operator, native walkthrough or player deployment.


[Same-side frontage bands](site-feeder-bands.test.ts) enters through the ordinary
installed writer. Two different remote bands can acquire distinct lawful
outlets on one side of an existing spine. A blocked mandatory band and the
four-arm cap are independent no-publication controls.

[Native infill](native-infill.test.ts) uses an explicitly linked Houses
shell, Levels partitions and an independently selected desk. It checks
both cold detail tiers and uses the actual near-only Havok player to walk
from the street through all three bays and back. It also checks an
unrelated five-bay shell, a replacement studio supplier, changed cold pins,
an obstructed far port, a shifted SDK socket and a duplicate floor. See
[the slab contract](../../../asset-packs/settlement/site/fit-out.ts).

[Portal clearance](portal-clearance.test.ts) distinguishes a valid centre
walk in a historically admitted socket from a truly unoccupied opening.
The optional Buildings/Levels pair checks both tiers against the native
clearance, including an upper far-only solid and a non-solid oblique
occluder with all vertices outside. A neighbouring oblique bracket with
the same broad-box overlap is legal. The test reconstructs the folded
leaf from cold geometry, walks the near resident through the three bays
and back, probes both shoulders optically and physically, and rejects a
changed installation offset. The existing [Player tool](../player/p20-fitted-home.test.ts)
retains its original exact reader.

[Private room sockets](private-units.test.ts) restores independently
named furniture in the same column on two different storeys, checks
both detail tiers and walks a near Havok resident round each chest
and back to the street. A bookcase tests the other bank. A false or
missing far bearing, an occupied aisle, a wrong pin and a resealed swap
of equally fitting cells cannot substitute for the original request.
See [the route through the actual wing](apartment-walk.ts).

[Shared access](shared-infill.test.ts) restores two- and three-storey
apartment wings and walks the near Havok resident in from the street,
up each incline, into opposite private rooms and out again. Both
detail tiers prove the real [retained decks](../../../asset-packs/buildings/apartments/README.md#site-shared-core).
A blocked far room, sealed landing, oversized cut or unsupported height
must not publish a partial result. Cold replay refuses a changed supplier.

The [stepped apartment case](private-units.test.ts) restores two
independent chests in opposite banks: an automatic position in
`2.left.1` and an exact pin in `3.right.1`. The [near Havok walk](walk-steps.ts)
starts on the street, climbs two 18-riser flights, reaches both chests
and descends to the street without a reset. Near and far readback bind
the original plate ends. A missing or optical-only far panel, repeated
ground tread or wrong supplier count must not advance the journal.
Six more two- to four-storey variants check both stock tiers, not
additional controller walks.

[Curved room circuits](room-turns.test.ts) recover eleven named rooms and
twelve spans across two elevations, then walk a non-axial approach in both
directions. The negative controls displace an interior chord, lower the
ceiling and change only optical or contact evidence. A required bend cannot
silently consume a stair or cut an edge out of a closed ring. See the
[opt-in edition](../../../asset-packs/levels/site/README.md#curved-terminal-approaches).

The [named-edge cases](room-turns.test.ts) add a second hard component
graph to select individual turns. The receiver rejects two overlapping
terminal rooms even when each independently fits. Both tiers of an
unqualified 1.7.0 route keep their exact attribute and buffer digest.
See [pinning individual turns](../../../asset-packs/levels/site/README.md#pinning-individual-turns).

The [resident graph walk](room-walk.ts) starts in an actual road slot,
enters the furnished wing, crosses all ten links of a ten-room graph
including two requested oblique turns and one raised loop, and returns to
the original road. It runs once fresh and again after cold recovery with
31 upward and 31 downward steps each. A push into each closed terminal
must fail without changing the grounded pose. Invalid far mechanical
roles, reversed risers and optical-only panels cannot commit.

[One continuous Level and ridge journey](level-to-ridge.test.ts)
uses a fresh opt-in installation of the [walkable Level](../../../asset-packs/levels/site/README.md#pinning-individual-turns)
and a [two-gate rock cut](../../../asset-packs/settlement/specialists/site/through.ts).
One ordinary World command requests two storeys, six connected nodes,
a named curved end and an abstract exploration role linked to a lamp on
the other side. A prohibited road transect prevents a surface-road bypass.
Recovery uses the same stock in reverse registration order. Both transferred
details must carry the measured 31-riser flight and mate the entire
excavated rim. The Worker transport is in process; native physics consumes
the recovered near tier only. Each tier transfers six local survey row
pages. The largest replies are 3,382,360 bytes near and 2,087,458 far
within the 5 MiB local page limit; these are not signed frontier packets,
resident memory measurements or mobile timings.

One spawn on the approach road and one continuous Player controller
connect the [indoor circuit](room-walk.ts), the whole 63.25 m road and
the [two-mouth traverse](through-walk.ts). The upper floor is 3.209 m
above the lower one. Its curved end is physically closed: the return goes
downstairs to the **same** entrance, not through a fictional upper exit.
The separate ridge descends 4.26 m, then climbs into daylight before the
isolated road to the light. Walking back reaches the original spawn under
the same native lease. Seed 130751 accounts for 5,451 input ticks: 1,210
street, 1,894 indoor movements, 188 unchanged grounded poses accumulating
swing distance, one deliberate blocked probe and 2,158 ridge and far-road
movements. Hard requests for an unsupported elevated or rear exit reject
without a committed batch. This is not a direct upper-floor tunnel,
automatic navigation, a default tool or a release gate.
Run `SCENURGY_REPORT_SETTLEMENT=1 npm exec -- vitest run tests/integration/settlement/level-to-ridge.test.ts --maxWorkers=1 --minWorkers=1`.

### Raised Levels port vs. installed terminal

[Native landing checks](raised-terminal.test.ts) place an upper dead end
first, then solve a real approach from the lower floor. At both LODs a
4 m +X landing and a 4.5 m −Z landing meet independent Levels receivers.
The [closed-window scan](raised-window.ts) retains every potentially
intersecting triangle for each exact test. Keeping the original wall, moving
a port by half a millimetre, or moving only one stream by a quarter mm
invalidates the joint. Full unfiltered Havok bodies also support two probes
on each of 31 treads, one on each riser, and a two-way capsule sweep of
the upper joint. This is not a resident climb, a World terminal or a
terrain replacement grant. The runs use 5/16 and 6/16 m goings; this does
not claim exact native hit coordinates at arbitrary horizontal spacing.

[Detached socket survey](raised-module.test.ts) uses an unmodified
`buildModule` cell at +3 m with a named `cell.loft.port.adit` attachment,
an 8 m Levels run and the tested Nature subtractive volume. The terrain
side supplies a measured Approach, **not** a Levels SDK port. Its test
field has a fixture pin, not an excavation grant. This does not place a
loft in a World or provide stairs to it.

At LOD 0 and 2, only triangles provably disjoint from the complete
17 × 0.7 × 1.8 m walk box may be skipped before the half-mm route reader.
No vertex is snapped. Both joints and all three owned floor strips must
pass independently on draw and contact triangles. Havok receives the
**unfiltered** bodies, tests both directions, the owners either side of
each joint and the rock roof. An intact wall in either stream fails its
joint. An unrelated closed cell between the joints leaves both end strips
clear but blocks the full transfer, including an attributed native hit.

In contrast, the [actual cold terminal](level-to-ridge.test.ts) at
4.258984088897705 m is sealed **and** its delivered floor is off the
half-mm lattice on both tiers. Even granting a name would not make
`readFaces` accept it. A real link needs:

1. An external socket distinct from an internal Levels edge (owner,
   terminal, pose, clear width and height) and a compatible measured
   datum or a newly surveyed transition, never rounded existing vertices.
2. A reserved transfer, independently supported for its full length and
   clear against **every** intersecting owner, not two passing endpoints.
3. A matching authorized cut and protected substrate receipt, replayed
   together with the socket and two-tier transfer under their exact pins.

Run `npm exec -- vitest run tests/integration/settlement/raised-module.test.ts --maxWorkers=1 --minWorkers=1`.

[Measured stair contacts](stair-contacts.test.ts) restore east- and
south-facing homes and read the actual structural faces at both tiers.
Starting in the street, a single near Havok resident climbs 18 or 2 × 20
risers into occupied floors and descends the same way. A low duct, hidden
slope, reversed riser, optical-only face, displaced corner, stale packet
and excess step count are independent negative controls. See the
[stepped supplier](../../../asset-packs/levels/site/README.md#discrete-stairs-inside-a-host).

[Stacked infill](stacked-infill.test.ts) restores two- and four-storey
dwellings from ordinary role requirements, reads each landing from indexed
stock, and walks the street-to-top route in both directions under Havok.
The three-storey controls include a hidden obstruction at far detail,
a displaced landing, an ungranted well, stale reader rejection and
independent style, side and pitch variations. See the
[continuous link contract](../../../asset-packs/levels/site/README.md#continuous-links-inside-a-host).
