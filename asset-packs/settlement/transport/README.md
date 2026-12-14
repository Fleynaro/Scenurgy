# Road structures

[Settlement providers](../README.md) · [Physical route evidence](../../../packages/generation/spatial/routes/README.md)

[Planar lane deck](planar-deck.ts) is a finite, directed, straight stock geometry provider.
It takes frame-space endpoints, width and physical thickness from a planner; no city
name, preset or site size enters the algorithm. Visual pavement and structure have
separate material slots, while contact is a welded closed deck. An unchanged recipe
rebuilds from its same frame-local measurements without a renderer.

This stock can be used on either axis and either travel direction. It does not
authorize land grading, structural supports, an approach or a junction. Check the
actual deck against the common road clearance verifier, then verify independently
authorized landings and support before attempting World publication.

[Registered road bearings](bearing.md) fit a column or retaining abutment to a measured
underside and a separate surveyed pad. Both visible and collision meshes must close
the load path, and the installed support must respect reserved volumes.

[Embedded bearing](embedded-bearing.ts) fits a bounded rectangular native slab
to continuous dry, uneven original terrain **without replacing it**. It
clips the original indexed visual and solid triangles independently in
their small local metric frames, proves complete horizontal coverage,
and retains a conservative exact elevation band. The original field and
its signed boundary triangles stay unchanged. Only the new solid intersects
the substrate: the nearest two 125 mm section planes keep at least 125 mm
of the slab above and below the observed band. A provider may ask for
independent `maxExposedMm` and `maxBuriedMm` ceilings in 125 mm increments
from 125 to 1,000 mm; the entire native section may not exceed 1,500 mm.
Every physical and visible representation must be one closed indexed slab
with complete actual top and sole coverage. Missing facets are unknown,
not holes the constructor is allowed to cover.

The [scoped frontage review](../../../apps/client/composition/site/regional-frontage.ts)
uses this fitting contract with the existing Routes stock, bounded signed
page delivery, a named reviewed v2 hold, and the ordinary World/F11 writer.
It does not replace terrain, overwrite a prior pavement/wet projection,
claim a vacant lot, or turn camera residency into authority. Its separate
`RaisedPavementSide` port confirms a real pavement-edge collar but intentionally
cannot mate a legacy at-grade lot/ramp automatically. A later verified
transition must supply that independent connection. This is a static
geometry fit, not structural capacity or arbitrary sloped street topology.

A separately reviewed [raised parcel receiver](../../../apps/client/composition/site/regional-lot.ts)
can attach an installed real Buildings shell to that same typed edge. It
reads the actual downward native rectangle independently in both draw and
contact streams at both detail tiers, and seats it on a closed plate made
by the existing planar stock provider. Any widening to the plate's 125 mm
construction grid must still be inside the original observed, empty held
scope. A small bounded vertical search respects both the continuous source
band and the Director's explicit walking-grade ceiling. The already checked
literal wedge now has an opt-in embedded bearing mode, not a promise that the
old flat-ground adapter will work at this grade. It measures the actual
two apertures, verifies the entire inclined pavement and retains the original
soil. With a positive result the native house, plate and join share the
same ordinary single-lot reservation write; the parent road and terrain
remain separate and untouched. No interior or door action is implied.

The two held-out raised-house cases have a 1.0 m join with 125 mm rise
(625–750 mm and 500–625 mm), replay both actual Buildings tiers, and require
only one authorized original native soil page under the particular lot.
They charge 823,534 and 867,720 B for measured lot preparation, respectively.
Native Havok rays attribute the runway, wedge, and apron to their actual
contact shapes; an ordinary capsule walks uphill and back downhill in both
restored Worlds. A genuine house spanning unobserved ground past that page still refuses
without changing its accepted road, as do stricter grade and burial caps.
No provider default, player automatic behavior or neighboring page grant is
introduced.

The [held-out native and analytic regressions](../../../tests/integration/settlement/site-regional-bearing.test.ts)
exercise two distant axes, explicit too-tight approvals, a removed actual
slab facet, and 128 exact plane-clipping oracles. Cold recovery rechecks
both original page fingerprints, exact shared terrain heights and actual
Babylon/Havok contact either side of the boundary. The two checked routes
span 52 × 2 m and 58.5 × 2.5 m at roughly 6,772 and 7,723 km from the start.
Each proof inspects 512 candidate stations, reads just two signed pages
(40,552 and 53,568 B), and charges 151,768 and 177,456 B respectively.
No new Worker, intervening page, retained Terrain recipe change or implicit
authoring action is involved. The existing [ranked feasibility path](../../../apps/client/composition/site/regional-selection.ts)
can now opt into both the road and lot retaining ceilings in one exact
scoped choice. It observes only covered signed ground, confirms the
real dwelling and shared viable join with both optical and contact tiers,
and applies the ordinary World coverage test to the two distinct metrical
footprints before offering its existing reservation review. It still
publishes nothing. The historic level profile stays unchanged when the
new option is omitted, and no camera visit or Continue creates approval.

The [ranked regression](../../../tests/integration/settlement/site-regional-selection.test.ts)
repeats the decision from the opposite adjacent region after cold recovery.
One seed accepts its first choice; the other refuses its first physical
alternative for a measured road obstruction and independently qualifies the
second. An outside-page lot
fails its required delivery profile, but missing data inside the page
is unknown and may not skip a preferred candidate. The two cases charge
1,312,016 and 1,138,860 B for the qualified pair, respectively, including
1,024 station reads across each search and its independent verification.
They transfer two and four actual signed pages, respectively, without
generating intervening addresses. Revisited source bytes are borrowed
only within that review and charged to each verification; no global
cache, wider scope or extra Worker is introduced.

[Road proposal](proposal.ts) negotiates a local topology over finite station and junction
centre domains supplied by a surveyed area. Fixed positions are singleton domains.
Given a centre, the planner derives cardinal junction ports rather than requiring
individual mesh endpoints. It retains bounded candidate visits, tries deterministic
per-domain preferences, and prunes incompatible axis and grade choices on each prefix.
The supplied survey may reject the candidate's claims before the physical network
verifier reads the geometry and native surfaces. Failure to find a candidate does not
prove the director's goal impossible. This provider does not assign land rights, infer
city-scale topology, prove structural loads, or publish a world.

[Support-chain selection](bearing-chain.ts) finds a non-overlapping sequence of native
bearings under a known elevated road section. The survey supplies eligible ground
witnesses and reserved lower travel or access space. Exact pier pins are mandatory;
unprotected stations are chosen under stable spacing, count and cost rules.
Every selected footing and deck contact is measured independently. A failed search
retains no geometry and makes no assertion about terrain outside the survey.

[Supported proposals](supported-proposal.ts) close the loop with the bounded road
search: a plausible roadway must not survive if a requested raised lane cannot
find its feet. Each candidate considers the other projected travel volumes,
including junction clearance, already selected bearing geometry and any separate
survey restrictions. The physical proof belongs only to the accepted candidate;
the survey still owns permissions and structural strength is outside this check.

After the director separately reviews and deliberately places the
reservation, an [explicit combined release](../../../apps/client/composition/site/regional-pair.ts)
can adopt both qualified raised assets in one ordinary F11 batch. The World
must already have an exclusive prior claim; a candidate, a camera demand,
or a same-batch claim cannot supply this permission. Requiring the exact
held revision fences the release against even an unrelated change. The
existing held frontage and lot suppliers independently reconstruct the
signed sources, both native draw/contact tiers, the supported join, and the
two disjoint uses before F11 will accept either asset. One witness attaches
both identities, measured shapes, and use records to the already-live
Terrain. Nothing is attached to a not-yet-born witness subject.

The [headless paired regression](../../../tests/integration/settlement/site-regional-selection.test.ts)
selects the real second acceptable far pair, preserves an independent old
hold, and cold-walks the measured uphill/downhill Buildings connection
in both directions. Either constituent's exact recorded birth retrieves
the pair; a standalone road or copied review is not partial proof, and
an altered signed input or advanced revision cannot publish a subset.
The old single-owner recipe readers remain exact; ordinary Continue,
cross-page foundations, traffic and unreviewed world expansion are not
activated by this release.

### Choosing a local district network

[District topology proposals](district-proposal.ts) take explicit required or forbidden
directed trips and bounded surveyed corridor opportunities, with required corridors retained as
written. A cheap graph pass discards missing required trips and disallowed connections before
using the work allowance for a geometric candidate.
The same exact road, clearance and foundation checks then evaluate each remaining whole
graph. If the cheapest corridor cannot be supported, opt-in survey alternatives can be
tried without relaxing authored pins or treating a road as traversable backwards.
Placement and topology budgets are shared over the whole search.

This is a local geometric component. It does not grant World actions, infer arbitrary
city-wide surveys, generate traffic, or claim civil strength.

[Crossing synthesis](crossing-search.ts) takes permitted endpoint stations,
optional facing, and a physical profile, without requiring a list of corridors,
turns or ramps. It derives a direct cardinal grade or either single level
elbow, chooses which arm changes height, and introduces a separately grounded
turn. It uses the existing grounded district verifier for each whole
alternative; scoped authority, bearings and independently prepared soil are
still the host's responsibility. The same explicit traffic policy becomes a
required trip and, for one-way crossings, a forbidden reverse trip.

All alternatives share one topology and placement allowance. A known physical
failure can lead to a lower-ranked alternative; missing evidence on a better
candidate is Unknown, not an invented obstruction. The returned fixed request
and choice can use the normal cold seal. This subset does not infer arbitrary
city topology, curved approaches, multi-page cuts or a new World writer.

[Crossing tests](../../../tests/integration/spatial/crossing-search.test.ts)
use varied opposing frames, trap the cheaper junction on its real native
shoulder, check actual bed and route evidence and cold reopen the exact result.
A direct grade independently uses actual paving and two surveyed piers on an
already published signed site without changing its World.

For larger registered land meshes, [bearing source excerpts](bearing-source.ts) copy the
whole original faces overlapping the exact footing in each stream independently. The
bounded broad phase does not sample heights, flatten a slope or attest placement.
Ownership/authority remains a host duty and the full bearing verifier must still measure
contact before a proposed corridor can use the result.

Existing ground can also serve directly as a [road bed](road-bed.ts). This proof matches
the entire visible and native deck underside against an independently registered substrate
in both streams, including exact longitudinal grade and shoulders. A missing strip or actual
inclination mismatch does not become a foundation based on sampled centreline height.

Use the stricter [grounded district option](grounded-district.ts) when the host has authorized
both road and land evidence. It admits every selected lane only with direct bedding or a
complete line of its own bearings. It separately measures every junction's full square
underside against an authorized direct bed. Connecting two grounded lanes cannot prove
a floating turning pad. Fixed lane and junction bed pins bind the real surface to the
requested source. When the request delegates a suspended pad to a column chain, the
same per-owner verifier uses its actual underside and rejects any column that would
occupy other travel, bearings, or protected facilities. Component success is geometric
only; it cannot certify strength, district terminal joins, obtain a grant or
publish a World.

Treat a terminal as immutable retained stock, not a road flag. [Terminal joins](terminal-joins.ts)
read measured owner stubs at their free ends, preserve exact scope and direction, and check a
directed linked trip through the new network. Inexact Site mesh rims are not rounded into this
lattice; a different verified boundary provider is necessary. The join does not authorize
publication or give a new traffic right.

[Joint district proposals](joined-district.ts) let one search choose stations using both
evidence obligations. The cheapest self-supporting detached candidate is rejected when its
actual terminal stubs cannot join. Ground and terminal evidence refer to the same accepted
candidate; neither can move an authored pin or confer an installation grant.

A nominated ordinary Site port can be [read as a literal rim](../builders/site/frontier-support.ts)
from its retained and first exterior rows in both visual and physical streams. The measured
vertices preserve their block-local Float32 coordinates. An exact planar connector must
not round them; use a separately verified transition if they differ from its profile.

An ordinary [literal sleeve](literal-seam.ts) may contain a narrower deck without rounding
an old street to the new road lattice. Both visible and physical openings must contain the
same proposed rim in a shared frame. Camber, turns or differing levels need another verified
adapter. This does not create stock or assert that the old junction is vacant or authorized.

A [literal grade transition](literal-transition.ts) can instead mate an
actual **free** flat cardinal end to a separately owned 125 mm station in
the same frame. The short connector keeps the literal old height, grades only
the new surface and has a fully supported horizontal underside. It checks
both real endpoint collars, native and visible soil, and the complete closed
connector facet incidence. A private finer dyadic measure is exact at all
admitted points; insufficient precision remains Unknown and the ordinary
stock lattice is unchanged. An interior cut between two existing arms is
occupied, not a free terminal. Offset centre lines, unproven support and
ambiguous enclosed volumes are outside this witness. No writer authority,
multi-page layout or verified curved/offset approach follows.

[Transition checks](../../../tests/integration/spatial/literal-transition.test.ts)
recover actual unrounded, separately oriented Site pavement, refuse its live
internal mouth, and corrupt only one native stream as a negative. Old stock
remains unchanged when the detached candidate is built or checked.

An [opt-in installed literal-road capability](literal-world/index.ts) can publish
the verified wedge and its separately owned level landing in one ordinary World
batch. The host must grant both new owners for an exact nominated free aperture
and reopen the retained pavement, substrate and obstruction coverage before
publication. The original Site carrier is not rebound. The compact receipt
pins separate render and native stream identities and the original Site recipe;
cold recovery (including an inherited batch) reopens the **same** selection and
checks both exact bindings and the originating admitted intent. It never adapts
a saved choice, runs a new search or asks for another grant. Unknown occupancy
and nearby unmeasured stock prevent publication in this exclusive same-frame
edition. The stock metadata declaration does not register a Site cell builder,
grant app/editor access, or change the catalog lock for an installation that
omits it. The [World integration checks](../../../tests/integration/spatial/literal-world.test.ts)
cover actual retained pavement at two pitches and bearings and reject a change
to the native support on independent verification.

A [lifted literal approach](literal-approach.ts) can extend that real, separately
owned bedded landing to a supported upper deck. The old non-lattice rim is
verified as its own indexed contact and is not inserted as a fictitious road
edge. The shared route graph begins at the actual first lattice contact and
checks required and forbidden trips on the new physical landing, grade and
upper stock. Ground evidence and independently measured piers refer to that
same candidate. The indexed approach and upper stock must stay in their own
longitudinal domains, including their support bodies; the host still owns the
obstruction census and grants. The [integration tests](../../../tests/integration/spatial/literal-approach.test.ts)
begin with two cold-restored ordinary Site journals and distinguish true
reverse reach from a physical ramp with lost native support. This bounded
proof does not grant a publication, turn, stream attachment or civil rating.

[Cold road choices](road-choice.ts) capture the chosen pins and topology after a
grounded proposal, not the candidate search space or the mesh buffers. Recovery
requires a trusted digest, the original admitted instruction and the same survey
identity from the host. It reruns the existing physical checks on only that
choice, with the selected beds and structural bearings. A cheaper still-legal
replacement is not the original World choice. Render/contact positions and
indices, routes and structural attachment geometry are measured independently
before matching the receipt. Nonempty forbidden trips are also part of the exact choice witness;
an older record with no such constraint keeps its original digest. This is a detached recovery primitive: the caller
still owns World authorization, storage, animation and native contact admission.

[Road stock projection](road-stock.ts) requires that measured choice, the host's
retained intent and survey scope, and its independent root digest. It emits one
member per lane, junction or physical bearing. The caller must assign distinct
owner IDs **before** solving and check them against its World. The stock reader
rejects duplicate member IDs even across unrelated support chains; retained
bedding is not a new owner. It checks the detached streams against the pinned
stock, including indices, normals, draw ranges and bearing parts, then removes
one exactly reversible translation. The local envelope is for occupancy only.
The independently indexed solid is never replaced by the draw or a solid box.

For each member, bind the frame and pose and seal its SDK `construction` with
the host catalog, provider package, dependency fingerprint and recipe version.
The `roadStock` rider identifies the one root choice, member, kind and local part
digest. No vertex or topology array belongs in that member's journal entry.
On recovery project the authenticated choice again and compare the entire
binding. The projection is limited to the original reference draw, at most
12 lanes, 4 turning pads and 64 supports (403,200 bytes of final owned
geometry and collision buffers at the stock maxima). It is not a new LOD
builder, terrain grant, structural rating or live physics adapter. A native
consumer must validate the local contact digest and apply the owner pose
once; an identity-only static binding cannot read translated compound parts.
To repeat the member proof, compute `sealMeshLayer({ geometry, collision })`
from the detached owner-local streams, then compare
`roadStockDigest(choice, member, construction, seal)` with the original
World rider. A fresh hash on its own conveys no placement or recovery authority.

## Native Routes span at two retained terminals

[The bounded proposal adapter](native-road-span.ts) connects two authenticated dry-road
ends by invoking the public [Routes roadway](../../routes/roadway/README.md) fabricator.
Its input is two already scoped terminal records with both indexed streams, not a
caller-authored set of meshes or layer names. It keeps the former owners and source
receipts. Independently measured direction, support and clearance must pass on the
new native buffers and both original approaches; a contact-only loss cannot be
repaired with visible pavement. LOD and section choices are explicit and the proposal
never changes a pinned width or purported travel direction.

This edition covers straight, same-level cardinal strips in the bounded signed
frame. It builds in a private +Z local frame and uses exact sign-and-axis transforms
into the survey; using trigonometry before Float32 conversion could shift an old
edge by a representable amount. The new geometry keeps the native analytic recipe and
both detached streams. Width/headroom and lane settings are independently checked.
Default settings omit raised markings, sidewalks and route furniture. A curved,
sloped, decorated or off-lattice route needs different certified evidence rather
than rounding to fit the existing reference verifier.

The original signed road stock and World versions remain unchanged. This adapter
does not issue retained terminal authority, claim foundation/load feasibility,
publish to the ordinary Standard World, instantiate colliders, or write any events.
The [ordinary Site's read-side admission](../../../apps/client/composition/transport/README.md#observe-two-retained-ends-from-standard)
can now certify both separately addressed ends under their true shared terrain
binding. That is **not** two independent retained lane owners for this builder.
A new authority layer must still allocate those identities and independently prove
full ground/bridge support, clearance, snapshot currency and durable recovery
before Standard can commission a native connection.

Reproduce with `npm exec vitest run tests/integration/spatial/native-road-span.test.ts`.
The held-out controls use two separately built reference lane pairs, two axes and
elevations, two actual Routes surface recipes, and every native LOD. An incomplete
collision stream, wrong snapshot, denied direction, narrowed section, and cancellation
must all refuse before providing a successful proposal.

### Long earthwork between existing cuts

`LiteralTransitionRequest.profile = "flat-retained-grade/1"` extends the
same exact retaining wedge verifier to an 8–56 m straight approach, up
to 6 m above its observed flat bedding and with a maximum requested
grade of 150 permille. It uses the same eight Float32-representable
corners and independently triangulated render and native contact
streams. The old profile still permits at most an 8 m splice and keeps
its exact recipes. The new envelope spends the same bounded face-read
budget and still checks both real end collars, open interior and full
bedding footprint; dimensions never imply that the land is clear or flat.

The [native upper connection](../../../apps/client/composition/transport/README.md#connect-one-retained-lower-stub-to-an-upper-portal)
uses this as a true paved embankment with retaining faces, not as a
floating deck, visual road overlay or judgement of long-term load
capacity. This kernel receives no World mutation rights.

## Support a native curved grade

The [swept retaining bed](swept-bed/README.md) verifies a complete, irregular
native soffit over original flat dry terrain. It has independently checked
whole-width body contact and LOD-neutral physics, and uses the existing
surface/grade/cut measurement before accepting stock. It is detached and
does not install a curved World writer.

[Two measured pavement ends](literal-transition.ts) use the original
short-prism verifier with a separate explicit source-format profile.
Both endpoint heights must be exactly representable Float32 vertices on
actual indexed source collars; a destination is never rounded to the
legacy 125 mm grid. Original topology, independent full-width bearing,
grade, gap and ownership checks remain mandatory. The [owned road to
building fixture](../../../tests/integration/settlement/site-held-frontage.test.ts)
exercises a physically different 125 mm / 45 mm connection.
