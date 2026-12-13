# Road source for a retained Site

[Survey viewport](../README.md) · [Physical road contracts](../../../../../asset-packs/settlement/transport/README.md) · [Independent integration probes](../../../../../tests/integration/spatial/README.md)

[openRoadSource](source.ts) is a client host read, not a command, an alternate
World reader or a renderer. It accepts a host-owned journal, the exact installed
Site kit, a selector and an abort signal. Example: use the Site owner's birth
revision, the registered dry outlet ID and the cell containing its first exterior
station. On a `Ready` reply, `source.surface(source.owner, "path")` reads the
retained paving; `source.surface(source.landId, "ground")` reads the signed soil.
`source.bearing(request)` crops only that soil, never road paint or a synthetic
plane. A patch still needs the [bearing check](../../../../../asset-packs/settlement/transport/bearing.ts).

## Open a saved measured grade

The [compiled grade v2 reader](../../../composition/site/grade-replay.edition.ts)
is a separate lock from the signed road survey. On ordinary Continue,
[grade display](grade-display.ts) locates the unique retained literal connector
and accepts the [replay's complete originally checked near page](../../../composition/transport/grade-replay.ts)
only from the same installed kit, owner, frame, journal head and read lifetime.
That capture is private and dropped when the attempt resolves, not a cache,
archive field or substitute for physical replay. Worker row divisions cannot
change the captured source. A broken or insufficient World proof refuses the
whole view, not just an individual road object.

The viewport attaches only the verified transition, landing, ramp, upper deck
and their bearings. The shared [road draw adapter](draws.ts) keeps the registered
opaque slot's finish distinct from its semantic picking part. Owner positions
are applied exactly once, with a combined display budget, then the [ordinary
Site viewport](../index.ts) uploads, shades, frames and picks the complete set.
Opening is optical only. It creates neither walking/streaming authority nor a
new writer. The independently verified [native contact adapter](literal-contacts.ts)
remains separate. [Cold proof and a wider survey](../../../../../tests/integration/spatial/literal-grade-replay.test.ts)
test exact full original bytes. The [browser witness](../../../../../tests/browser/literal-grade-continue.spec.ts)
uses actual local checkpoints, pointer picks and refusal after a changed footing.

## Check traffic under a slope

The [measured clearance policy](clearance-policy.ts) keeps the signed
terrain and obstacle census, the whole page bounds and the usual broad-phase
checks. When a declared ramp's enclosing box overlaps a protected road or
obstacle, its low endpoint can lie well away from the actual crossing.
The host requires complete closed meshes with matching bounds in both
indexed streams; it clips their actual triangles over every conflicting
protected footprint. Positive projected area and an unchanged exact lower
boundary at or above the protected height are required. Empty, incomplete
or unsupported evidence remains a refusal. This does not change level
spans, authored grades or either road's permitted route edges.

The [layered World proof](../../../../../tests/integration/spatial/layered-road-publication.test.ts)
checks fixed published choices across cold readback, two rotated low
approaches, a genuinely raised original street and an incomplete native
shell. The original signed read binds the same source and stock hashes;
there is no new journal field, writer, motion permission or player tool.

## Discover outlets from a retained World

Use the [installed source facade](../../../composition/road-sources.ts) when
starting with the journal, rather than an already nominated page. It loads only
the verified Site edition declared for the exact lock and requires that
edition to expose the measured layered-road capability. It checks the one
retained Site and its original write receipt, then enumerates dry frontier
road ports without measuring any signed page. For each port the first
exterior station determines its signed block using floor division, including
a negative rim. Two ports may belong to the same block and remain distinct.

Open one returned option with that same journal. An option object is tied to
the discovering head, view and cancellation signal; a copy, foreign World
or sibling cannot recreate it. On Save and Continue, rediscover from the
restored branch. The normal source reader again checks both mesh streams,
that specific physical mouth, current occupancy and the original publication.
Even a fresh list is not a promise that a listed page can be occupied or that
a crossing can fit. This facade opens a read, not construction, a clearance
grant, or a transport planning policy.

[Integration](../../../../../tests/integration/spatial/installed-road-outlets.test.ts)
authors two conventional street sketches on rotated signed boundaries then
reads and cold-renews a selected outlet without supplying a page, a full
selector, an injected projection, or a finished road layout.

## What the host checks

* World, timeline, catalog, unique live terrain owner, original binding and its
  birth revision precede materialization. The [Site history reader](../../../../../asset-packs/settlement/specialists/site/history.ts)
  must still restore the exact birth request and plan. A later unrelated World
  action does not reset that origin. Appended Site geometry, unresolved reserves,
  another owner in the same Site frame or any occupancy in the selected road
  frame are outside this edition. It makes **no** clearance claim about remaining
  stock or spatial relationships to other frames.
* The actual outlet, not merely a road flag, must lead into the nominated block.
  [Measurement](evidence.ts) rebuilds only the original near survey and that
  signed page. It uses the same stock checks, dry-arm obligations, [native
  contact reader](../physical-surfaces.ts) and [basis](../frontier-basis.ts)
  as signed exploration. Origins are in metres relative to the Site. The page
  is Y-up with the same axes; nonzero positions are allowed, but a feeder
  requiring an additional fractional native phase shift is not yet accepted.
* [Sheet extraction](streams.ts) keeps soil and paths separate. Each stream
  retains whole triangles in its original frame. The contact face ordinal, not
  a shared vertex number, identifies the matching draw corners. Inconsistent
  streams refuse the whole read. Both exact three-point mouth rims stay in the
  signed frame. An origin offset does not imply an exact physical join.
* A live issue is checked by object identity with `roadSourceCurrent`. Keep the
  actual journal, kit and signal alive through verification. A concurrent
  head or view change retires the source. On cold recovery repeat admission;
  the digest binds both measured streams, the recipe, originating command and
  coordinate authority, not the old session epoch. A copied receipt cannot
  authorize another read. Lookup arrays are disposable copies.

## Cost and limits

At most 100 World revisions, one complete near response plus a single 8×8
page within **5 MiB combined**, and at most 64 lookups sharing a separate
**5 MiB cumulative copy** allowance. Both limits can be lowered. A partial
response or exhausted allowance is a refusal, not an infeasibility conclusion.
The host can yield before builds and during contact readback. Abort during open
throws; after issue it retires the lease. No live render loop, worker, body or
World events are created. Drop the receipt after use.

Run `npm exec -- vitest run tests/integration/spatial/road-source.test.ts`.
The [tests](../../../../../tests/integration/spatial/road-source.test.ts)
compare against the independent signed road fixture, exercise real flat and
tilted bearing contacts, and check cold reissue, changed writers, missing
streets, occupancy and resource refusals. No placement grant, automatic turn,
load rating, traffic simulation or game activation follows from this read.

## Read local crossing clearance

[readRoadClearance](source.ts) joins actual paved and soil triangles from the
two already verified frames. It takes a closed window **inside** the signed
page and a requested traffic height. Each paved region encloses actual render
and native faces inside individual traffic cells. Compatible boxes can merge.
Other known opaque or native solid owners contribute separate obstructions.
The upper terrain bound does not assert a planar bed. Mouth corners and paint
alone cannot justify a traffic volume. Missing contributors, an out-of-page
request, excessive boxes or a retired lease give Unknown, never vacant space.
The read admits at most 65,536 paved and soil faces, 48 result volumes and
the same host lookup and delivery budgets as the other source reads.

The [supported road adapter](clearance-policy.ts) adds these restrictions to
the existing pier supplier and checks an elevated deck against the same window.
Original host constraints remain effective. This conservative preflight may
decline an otherwise possible grade; independent road, foundation, access and
World checks are still required. Same-grade joins need their own transition
proof. This does not open a player writing path or extend beyond one signed page.

[Outlet tests](../../../../../tests/integration/spatial/installed-road-outlets.test.ts)
check actual paved corners in both streams, distinguish a lower obstruction from
a higher profile on two rotated surveys, reproduce the cold measurement, and
exercise scope, stale and lookup limits. The [layered writer regression](../../../../../tests/integration/spatial/layered-road-publication.test.ts)
uses the measurement for publication and independent verification without a
hand-sized traffic reservation.

## Inspect one grade across page cuts (geometry only)

[Reach fit](reach-fit.ts) cuts a directed cardinal incline in Site millimetres.
It requires independently nominated homes: one child per signed page, plus
every other clearance owner in its home once. [Page fit](page-fit.ts) checks
both indexed slabs separately against the original tangent and full end rims.
Foreign sheets meet one inclined headroom volume, including caps on a cut
and overhangs outside their home. Only the two supplied endpoints form the
oriented arc; a crossing or cut adds no turn or reverse. Missing scope or
exceeding eight pages, 32 owners or 5 MiB of indexed inputs gives `Unknown`.
This cannot grant land rights, prove foundations or activate a scene or actor.

Compare [survey bounds](../../../../../tests/integration/spatial/regional-ramp-preflight.test.ts),
[single-page fit](../../../../../tests/integration/spatial/road-page-fit.test.ts)
and [joined cuts](../../../../../tests/integration/spatial/road-reach-fit.test.ts):
a 100 m incline can fit 30/60/10 m pieces but not one 60 m page.
Run `npm exec -- vitest run tests/integration/spatial/road-reach-fit.test.ts`.

## Inspect an already committed upper crossing

The ordinary Site viewport accepts a [committed optical attachment](committed-display.ts)
only from the same journal, reader and independently restored group. It holds
one attachment on the original Babylon Scene. It renews one signed worker
page, authenticates its actual attributed display digest and the retained
survey, and copies and re-seals every road owner's visible and contact
streams before making any draw pickable. The meshes use the exact Site-space
translation of that page; neither the stock positions nor the original Site
draw receive a second owner translation. The existing shared materials,
optical pick map and orbit camera remain in use.

This is a bounded optical inspection of the signed page and original Site,
with a view framed on the committed upper span. It does not start a native
road body, walking, additional signed pages, or World generation. The owner
removes its draws and selection together on cancellation, stale World, or
scene teardown. A failed member never partially appears. Once the entire
overlay is checked, the shared solar depth map frames the actual indexed
bounds of the retained survey and translated page. The deck and piers cast
onto the lower pavement. Thin pavement-only draws stay receivers instead of
casting self-shadows. Withdrawal restores the old Site caster list and aperture on that
render turn. A renderer open from Continue must recover the group's exact
revision and command receipt; the saved camera and a printed address do not
grant display.

The [native local test](../../../../../tests/integration/spatial/committed-road-display.test.ts)
publishes a reviewed span and independently restores it on a fork before
reading the real worker terrain. It discriminates lower and upper surface
picks in the same Babylon scene, then revokes the whole attachment by changing
the writer. An altered normal or copied group refuses before any draw is
added. These NullEngine checks are not GPU pixels or device benchmarks.

## Opening a continuation

The [checkpoint store](../../../world/root-checkpoint-store.ts) restores a
verified root and forks a new writer. A selector alone on that child cannot
read an inherited Site: its active `timeline` differs from the original
publication. Do not stamp the old survey with the child's name or pretend the
parent is the current writer. The trusted host first pins the original
publication to the chosen descendant; the pin never enters selector data:

```ts
const scope = { ...selected, timeline: child.head().timeline };
const pin = inheritedRoadOrigin(child, kit, scope);
const result = await openRoadSource(child, kit, scope, signal, {}, pin);
```

[Origin verification](origin.ts) joins the terrain birth event, revision index
and matching terminal receipt from that [journal's history](../../../../../packages/world/history/journal.ts).
The receipt cursor can differ from the revision. A nested fork uses the
original issuing timeline, not necessarily the immediate parent. The verified
parent prefix must include the event, sequence and receipt cursor. A sibling,
a stale writer, a copied pin, or even another outlet on the same page cannot
reuse this host-only observation. Reissue after any cold restore. A root
reader needs no pin. The [installed Site protocol](../../../../../asset-packs/settlement/specialists/site/generation.ts)
does not authorize a continuation to generate a new Site.

The resulting `source.timeline` names this reader's timeline;
`source.sourceTimeline` names the original terrain publisher. The terrain's
v1 digest stays anchored there. This confers no authority to publish roads,
ignore new occupancy or reuse an ancestor's live lease. The [lineage
tests](../../../../../tests/integration/spatial/road-source-lineage.test.ts)
cover two rotated surveys, late receipts, nested recovery, independent sibling
reissue and refusal to generate a new Site on a continuation.

## Read a remote pavement opening on an already authorized road

The [pavement port reader](pavement-port.ts) starts with the original
retained outlet, its actual live Terrain binding and the original
terminal receipt. The host requests one signed seam and a width in
exact millimetres. Both adjacent stations must already have the
same dry, level outlet lineage. A different valid outlet, an interior
station away from a page cut, water and an unavailable or off-lattice
source cannot nominate this port. The aperture must fit the retained
Site authority. This is not permission to excavate, build a road or
claim shoulder space.

The reader uses the existing worker channel for two ordinary signed
pages and independently reconstructs them under the same retained
source and 1.5 MB per-page ceiling. A page digest must match. Each
side must cover its entire 0.25 m-deep test rectangle with exact
upward **path** triangles in both the visual and contact inputs.
A ground patch, thin notch or relabelled triangle cannot replace
pavement. The World, source recipe, original outlet and canonical
signed station identify the port. The measured width and both
stream fingerprints are separate evidence; neither a copied receipt
nor a camera position mints a local projection.

The absolute XZ address remains in exact signed millimetres. Each
incident walking basis is captured from the ordinary dry-road
placement adapter. Subtract that basis before converting the small
offset to Binary64 metres and then to native precision. Never cast
an absolute World coordinate to Float32 first. Signed axes and
fractional scope inputs that cannot be represented by the exact
chart are rejected rather than snapped.

The [native regression](../../../../../tests/integration/settlement/site-far-pavement.test.ts)
reads the original lane nearby and the retained continuation at
−6,392,075 m. At the far cut, absolute Float32 erases the difference
between 120 mm and 180 mm; both ordinary neighboring 5×5 windows
keep all 12 sampled positions within the same 0.5 × 2 m measured
aperture and report the same owners and World millimetres. The second
window reuses 20 of the first window's signed shapes. The two actual
port-page transfers total 78,600 bytes. Cold readback produces the
identical far receipt. A valid different lane, out-of-scope
window, fractional input and a changed worker path vertex all fail.
No pages between the bounded test windows are prepared.

This is an indexed pavement/approach witness, not a vehicular routing,
clearance or doorway claim. The port refers to the existing Terrain
carrier; temporary native page owner IDs are not new durable road
entities. It neither creates a street in previously unpainted land
nor attaches a sparse hold, emits an event, changes a roster or drives
a player. The ordinary source reader still refuses a frame with other
live claims. A separate [held access recipient](../../../composition/transport/README.md#opt-in-to-one-held-dry-far-approach)
checks a named claim against a complete occupancy census and remeasures
its actual side rim and bed before it can publish a small approved spur.
This does not authorize a new unpainted region's road.

## Publishing one measured local crossing

[Layered road execution](execute.ts) connects a host-linked transport plan to
the ordinary World coordinator. The separately installed road edition has
exact measured stock providers, not flat Site cell recipes. Do not infer an
executable layout from the catalog name alone. The runner needs a real
installed plan projector and survey/clearance port for the chosen region.

Before planning, the host grants complete finite member assignments for one
retained Site, page and package. It cannot combine the roles of separate
alternatives. The candidate binds distinct lane and support assets and a
single compact appendix on the original terrain owner. That record preserves
the typed command, original survey authority, selected topology and per-owner
recipe digests. Geometry arrays are not written into World history. At the
publication barrier a fresh source lease must reproduce the exact selection
and resulting bindings. A candidate with a missing footing cannot advance
the World revision.

The [publication checks](../../../../../tests/integration/spatial/layered-road-publication.test.ts)
use two real signed surveys and ordinary World admission/commit. They verify
logical recovery of separate owners and terrain after a checkpoint. This is an
opt-in execution port, not a full city layout strategy or a player command.
The fresh-placement reader still refuses an occupied page. There is a
separate read for a committed group; neither read activates a physics body.

## Restoring one published group

Use [restoreRoadGroup](source.ts) with the host journal and linked
[RoadRecoveryPorts](road-group.ts). Its selector identifies the current
world, timeline, catalog, terrain owner, **road** revision and terminal
command cursor. Do not derive the latter from the revision. No list of
approved occupants is a valid input. The projector receives the receipt's
original normalized command, intent and prior revision, plus a separate
current snapshot. It must rederive the authorized alternatives **without**
adapting them to the winning membership. It cannot depend on a fabricated
historical view. A fork projects the current reader's timeline while the
signed terrain and original road command keep their true publishers.

1. Look up that exact event batch and local or inherited terminal receipt.
   Check the branch prefix, typed command hash (64 KiB), appendix digest,
   recorded choice (96 KiB), original Site and issued page. Verify one
   complete authorized assignment of up to 32 live owners, each original
   birth, SDK recipe hash and provider/package/role/frame. No geometry is
   opened for foreign occupancy, a tombstone, a reservation in either
   inspected frame, or a mismatched recipe. The ordinary placement read
   still returns `Occupied` on this same road page.
2. Re-read the genuine signed survey under the same source budgets. The
   [fixed-choice recovery](recovery.ts) checks the original cells, topology,
   bearings and both mesh streams against real current stock. Neither a new
   best fit nor the newest appendix overrides the selected publication.
   Reconstruct the stock and compare the **whole** asset bindings, including
   translation. Translation is outside the recipe digest and is checked at
   this second stage. A failed provisional lease retires immediately.
3. Keep the original group and check `roadGroupCurrent(group, journal, kit)`
   before use. The check covers host identity, not bytes in a caller-owned
   draw/contact array. A runtime handoff must independently re-seal its own
   detached streams against the retained recipes. Drop stale observations,
   including after an unrelated command or writer change.

The [recovery probes](../../../../../tests/integration/spatial/layered-road-recovery.test.ts)
exercise two signed orientations, a cancelled predecessor, a nested cold
continuation and fresh suppliers that actually prefer a different footing.
They also isolate a changed pose with an unchanged recipe. This is an
opt-in read of one group, not permission to build additional roads or infer
clearance in another frame.

## Park a complete road group for a signed window

Use [prepareRoadPage](runtime.ts) after `restoreRoadGroup`, with that exact group,
journal, installation, a right-handed V2 scene and a host signal. A fresh
recovery is required on another World, fork or head. Passing the same fields
in a new object is not a new issue.

* The [page readback](page-stock.ts) checks the entire live inventory, member
  placements and SDK descriptors before copying any geometry. It detaches all
  incoming mutable layers before yielding, then compares fresh owner-local
  visual **and** contact seals with the original World commitment. A missing
  member or a changed face rejects the page before any native upload.
* V1 allows up to 32 members at 6 KiB each, capped at 192 KiB together.
  `maxBytes` can only lower that limit. `visualBytes` and `contactBytes`
  measure the indexed payloads, not GPU allocations, transient hash scratch or
  Havok memory. No partial set is returned on exhaustion.
* A successful page owns one draw and one **unbound** native shape per member.
  Both already include the member translation relative to the signed block.
  For a floating viewport apply only `page.origin - window.origin` in XZ, to
  both layers. A nonrepresentable point, a point outside this single page or a
  different kind of pose requires another adapter. The visual ranges retain
  the original slot-to-part map; contact attribution is per body.
* `roadPageCurrent` checks this parked issue, its original group and backend,
  not the contents of a subsequently transferred draw. Keep exclusive custody
  of the draw buffers. Never infer complete coverage from this page alone.
  The host must account for retained pavement, terrain, other obstacles and
  owner conflicts, and recheck the live group before any handoff.
* Abort during staging unwinds every allocated shape. On a successful return,
  ownership transfers to the host: revoke the parked page on expiry, unbind
  any bodies first, call `page.dispose()` and drop the draws. There is no live
  player, renderer or physics lease switch here.

[Paired probes](../../../../../tests/integration/spatial/road-page.test.ts)
measure the retained lower street and elevated members together, in page and
Site coordinates. They test independent optical picks and native queries, not
a screenshot or an enabled player path.

## Stage the nominated page beside its ground

A road may be published separately from the original Site. To join their
physical inputs, create an [anchor](anchor.ts) from a live recovered group,
the issuing installation and the actual request and plan returned by
`restoreSite`. Only its exact signed field may be used with this anchor.
Pass the anchor to [prepareFrontierSolids](../frontier-contact.ts) for the
retained survey and signed pages. This path is optional and **unbound**.

* The base and nominated page each have to match their own soil and paving.
  Recheck the actual worker draws and the independent contact readback against
  the original four pairs of render and native stream hashes. These checks
  do not consume surface lookups or issue another grant. A valid upper ramp
  cannot supply missing paving below it.
* Only the nominated page gets additional unbound native shapes and [draw
  records](draws.ts). Keep each owner, normal, corner order and part label.
  Separate contiguous stone and metal runs, without welding shared rims, and
  reject unsupported materials instead of guessing a fallback. A new stock
  provider with the same opaque construction contract needs no layout branch.
* The original packet, its digest, terrain contact and all extra stock fit
  **one** 3 MiB cell reservation. Count the original stock streams, 4 KiB
  metadata allowance per member, a separate digest reservation and the complete
  display aliases (including colours and range names). The retained survey has
  its own existing budget. These are input charges, not driver memory figures.
* Keep exclusive ownership of the draws. `roadStageCurrent` checks the
  unbound issue, not visual bytes after handoff. Dispose all unbound shapes
  after use. This stage alone does not constitute a resident window, transfer
  a supported player or enable any menu item.

[Joined readback checks](../../../../../tests/integration/spatial/road-stage.test.ts)
use independent cold continuations and shifted footing choices. A changed
paving vertex, a disagreement confined to the physical stream or a missing
byte of attribution budget rejects the whole staged page.

## Nominate footing heights from the original road source

`measureRoadSourceOffers` enumerates bounded footprints without inventing a
foundation height. The issued source lends only the exact original cropped
visual and native sheets for each footprint. It charges the same count and
byte limits as ordinary source reads and never returns a partial success after
exhaustion or retirement. These candidates are not a completed deck, World
publication or active road. The ordinary route and support checks still apply.

An installed host may use [the lane offer policy](offer-policy.ts) to apply this
measurement to particular declared, supported lanes. The measured deck thickness
locates the underside relative to the actual chosen station tops. The host
provides prospective support IDs under the existing finite World grant. Other
lanes retain their usual suppliers. A repeated placement in one lease may reuse
its bounded measurements, but cold verification renews the original source and
rebuilds the exact selected stock. [World checks](../../../../../tests/integration/spatial/layered-road-offers.test.ts)
exercise classified exhaustion and verify there is no replay mutation.

## Inspect an isolated candidate without withdrawing the previous bodies

With `{ paired: true }` on the [anchor](anchor.ts), every verified triangle
stream is cooked twice during staging, before either copy is attached. Do
not reuse a shape through two identity containers: a shared Havok mesh
still shares its child filter and can block queries on the other view.
Each leaf must belong exclusively to one channel for the entire cook.

* Charge both native inputs for the original and every signed block. Draws
  remain single. The original draw, digest and both contacts must fit the
  existing 5 MiB ceiling. Each charged block still fits 3 MiB and the stock
  subset still fits 192 KiB. Refusal is preferable to dropping the second
  cook, a support or an original surface.
* [Window inspection](window.ts) checks the base, all 25 signed addresses,
  the specific scope, registration, local phase, owner uniqueness and
  held bodies before binding another bank. Both windows must include the
  nominated cell: a distant land-only window is not a valid substitute.
  Even its exact public nomination is not a key for mounting an incomplete
  subset of the private native bank. A candidate never changes an
  earlier shape's filter, placement or identity. Dispose its temporary
  bodies before releasing the shared staged leases.
* Use the [private bank](../../../physics/static-banks.ts) attribution
  object itself. Its mask gates **both** phases of an upright cast and
  the scoped ray. A foreign scene, borrowed group, altered membership,
  incomplete page set or unexpected third-party body cannot serve as the
  second window. An ordinary, unbanked scene keeps its ordinary queries.
  Inspection alone grants no coverage, actor movement or visible frame.

[Two cold probes](../../../../../tests/integration/spatial/road-banks.test.ts)
exercise both channels through actual native contacts and check the earlier
window again after rejecting or disposing the candidate. These are not
device or screen performance measurements.

## Carry the original grounded walker under one private group

This is an opt-in physical handoff, **not** a menu, renderer or scheduler
registration. Pass the exact paired anchor to [frontierContacts](../frontier-contact.ts)
with the separate, live local walker from the same original draw. Both
windows must include the nominated cell. Keep the owner and all charged
page leases alive until their corresponding bodies are removed.

* The current actor, body identities and epoch stay in service while an
  isolated prospect is being prepared. All signed addresses and the
  original path and shoulder probes remain mandatory. A failed prospect
  is discarded, not followed by a destructive reconstruction of the old
  actor. A newly supported position is published only if the captured
  starting tick, pose, support and lifetime are still current.
* [Draw comparison](draws.ts) checks the unfrozen typed arrays against the
  private SDK mapping at admission, not a digest newly computed from the
  suspect copy. The [native check](challenge.ts) uses the other diagonal
  of a deck deliberately: samples near all three visual corners can detect
  a missing collision half that a single central witness could miss. It
  also challenges the vertical shaft walls of each required bearing. These
  are bounded positive witnesses, not a proof of every point of a surface.
  Query coverage remains the old inset. A changed original installation
  must not inherit membership, and no visual mesh is published by this API.

[Live carry controls](../../../../../tests/integration/spatial/road-handoff.test.ts)
include silent substitutions after the original stock was already sealed.
Neither a good upper deck nor an intact street centre excuses a missing
outer shoulder. A passing native trial is not evidence of optical residency.

## Prepare one disabled display

[prepareRoadDisplay](display.ts) accepts an existing, uncut finite view
and local walker, empty regional backend on the same engine, borrowed
scene finishes and a paired nomination. It does not call the scheduler,
switch a controller, enable a mesh or add one to the visible pick map.
Both a second cold journal and an installation with the same lock but a
different identity need their own recovery. This narrow receiver requires
the one nominated cell at its own origin, one ordinary near survey band
(size ≤ 32) and no optional raster subdivision.

* When recovering a published group, [independent reconstruction](evidence.ts)
  computes two private full-draw witnesses from the journal and installed
  constructors, not from the worker answers they will check. The existing
  four physical/render sheet digests in history remain unchanged. Authenticate
  a private [comparison copy](display-streams.ts) under each witness before
  using exposed arrays. A later synchronous check compares bytes, scene,
  transforms, labels, material and actual bound indices, including every
  collapsed slot. Verify the SDK member batches against their own private
  stock mapping, not just the independently checked land.
* Retained (5 MiB): original and comparison arrays including ranges, a
  128-byte digest, both native inputs, full independent replacements for
  affected earth batches and each replacement's masked index copy. Signed
  (3 MiB): packet including its fixed header, private comparison copy,
  128-byte digest and the full paired page charge including all stock and
  display copies. Smaller limits only narrow the respective allowances.
  These figures concern managed streams, not opaque driver or Wasm heaps.
* Only disabled replacements receive [section writes](../signed-sections.ts).
  Failure and abort release their owned meshes and unmounted shapes, never
  borrowed materials or the prior actor. Keep the lease until discarded,
  then call `dispose()`. A successful `verify()` is a local check, not a
  transferable grant. The full window, shader readiness and a reversible
  visibility barrier before releasing the previous native bank are still
  required before live adoption.

[Cold controls](../../../../../tests/integration/spatial/road-display.test.ts)
use real Babylon indexed meshes and Havok owners. They do not render a frame.

## Inspect a complete paired carry without selecting it

Only the exact paired [physical owner](../frontier-contact.ts) supplies
`paired.prepare(centre, blocks)`. Keep the original and all signed leases
charged and alive. This synchronously binds the spare channel and runs
the **same** production checks and upright adoption as `admit`. It returns
frozen observations, not a controller, grant, or method to select a bank.
Only one prospect may be held. Reentrant or competing demands are refused.

* `current()` checks the source pose by identity and the live input clock
  separately. Even an equal replacement pose, or an idle tick without
  motion, expires the trial. This is an admission check, not a hot loop.
  A stale check drops the prospect. Otherwise call `discard()` once before
  another demand. An old handle cannot discard a replacement even when
  their proposed epochs match.
* The existing physical-only `admit` always performs its own fresh checks.
  One selected row carries its epoch. A failed prospect never replaces
  the old actor. Failure retiring the old bank **after** selection does not
  undo the new pose. Neither path synchronizes a live viewport yet.
* If native removal throws, keep every receipt identified by
  `paired.quarantine.owns(page)` through teardown of the private backend.
  No retry or reuse in this scene. The reported count and bytes describe
  existing unique physical input leases, including the retained source,
  **not** an extra draw charge or an estimate of opaque native memory.
  Do not infer safe reclamation from the public body list alone.

[Interrupted retirement checks](../../../../../tests/integration/spatial/road-prospect.test.ts)
fault the actual plugin after public row removal. The two phases must
leave different selected banks with the correct lower and upper owners.

## Hold a bounded private pair, without electing a frame

[prepareRoadCustody](custody.ts) has **no** regular player or menu entry.
This application-only step accepts C’s exact cold display host and paired
nomination, its anchor as the first centre, and one preselected cardinal
neighbour as the only other centre. The owner borrows the actual finite
view, materials, actor, installation, trace, worker and private regional
backend. It never constructs an alternative field or uses a new World.
Opening two custodies against the same live view or backend is not allowed.

* Standalone [display](display.ts) still requires a vacant backend. Under
  private ownership its disabled seed, complete retained proof, signed page
  and sole worker reader pass together once. When a prospective bank is
  registered it is the physical owner's responsibility to prove *all*
  those bodies; an occupied scene is not a general exception. Surface
  copies use a single optical origin, even for the second native placement.
  The fixed scope rejects nonzero phase, partial coverage, moved buffers,
  missing finish or an incompatible journal, owner or generation.
* The existing detail scheduler holds two overlapping radius-two demands,
  one producer at a time, 25 roots per demand, 30 distinct addresses. No
  parking. The 20 common addresses borrow identical receipts. The other 29
  pages beyond the nomination, including empty addresses inside the retained
  survey, use a real worker reply and a separately capped reconstruction
  from the pinned field. Compare actual indexed Babylon inputs, including
  normals, colors, attribution, placements and cuts, at the barrier only.
* The original controller remains selected. A hidden window may request
  the same [nonpublishing physical trial](../frontier-contact.ts); discard
  it before another trial or before releasing its window. Cancelling a demand
  cannot pull the floor out from under a prior or already transferred trial.
  A failed second operation retains the first lease. After an interrupted
  native removal, no further trial can start. A false close keeps the costs
  and holders charged until the private regional scene is actually torn
  down; retry close only after that teardown.
* [Input charges](custody-bytes.ts) count the entire attributed draw and
  comparison copies, additional optical placement of the surviving survey
  and the collapsed index copy, the original local contact input and both
  signed native inputs, SDK references and headers. Actual transferred
  worker arrays are already **in** the optical charge. The transport's
  separate reservation still includes unsettled work; it is a bound, not
  measured heap usage. The preexisting recovery's metered terrain
  sheets and raw published stock are a separate borrowed scope. The 5 MiB retained and 3 MiB per signed address
  limits do not imply that a 90 MiB signed ceiling is a device target.

The [two nested cold proofs](../../../../../tests/integration/spatial/road-custody.test.ts)
use real Havok and disabled Babylon meshes. No opt-in frame selector,
simultaneous camera/contact publication, pixel result or handheld benchmark
is implied. Those require the consuming renderer and a separate end-to-end
check before this can replace any live host.

## Pin a paired scene through one real render call

[openRoadTurns](custody.ts) is a **private** consumer of the charged
two-window owner, not another World grant, an option on a saved command
or an ordinary player registration. It requires the exact restored group,
the matching near survey and actual survey walker, a second, private
native backend on the same engine, the [turn scene](turn.ts), one fixed
camera and its actual depth target. It does not infer authorization from
the lock alone. A different journal, even with the same payload, does not
issue this mount.

* The renderer can hold off-list uploads in Babylon's administrative
  `scene.meshes` list. An enabled bit alone cannot display one. The elected
  identity also gates each mesh's effective enablement, predicate-free ray
  picks, pointer filters, normal camera candidates and caster membership.
  A requested shift keeps the first optical basis. Native input retains
  the independently measured current basis. The two origins' difference
  is applied only at the camera / ray boundary.
* The only election is the [physical owner's](../frontier-contact.ts)
  existing guarded admission. Its extra veto checks the paid display
  after Havok callbacks and binds immutable membership to that exact
  attempt, never a reusable epoch number. The final carry checks remain.
  A single lexical reference selects that row. There is no listener,
  Babylon call, observable property assignment or disposal in the swap.
* A complete call to Babylon's scene render, not one of its callbacks,
  pins the choice. An early reentrant observer cannot elect a second
  window. The old active cache is cleared before a changed turn's
  callbacks. Depth rendering is not separately callable; a missing
  depth pass, stale source, changed camera, unsupported cache mode or
  thrown render cannot silently acknowledge the new turn. Movement
  remains paused until completion.
* Both optical leases stay charged to the host until close. The outgoing
  physical bank is retired only after the first returned replacement
  render. Ambiguous old native disposal freezes the selected replacement
  and holds the resources to actual scene teardown. Never reconstruct
  the displaced actor or report that an interrupted render was displayed.

[Two independent crossing tests](../../../../../tests/integration/spatial/road-turn.test.ts)
exercise real Babylon and Havok callbacks with a NullEngine. They do
**not** certify GPU submission, visible pixels, a production camera/input
handoff, multiple cameras, a free-flight mode or live player deployment.

## Activate a retained literal grade route

[Literal grade contacts](literal-contacts.ts) renew the separate committed
gradejoin edition, including the exact inherited old road and landing. The
receiver reproduces complete bounded Site native ground from its retained
near plan and checks both original soil/pavement stream identities. The road
stock is independently sealed, then the exact retained translation is applied
once before issuing native pins. Every live World occupant must be accounted
for. Missing, detached or reissued stock does not lend authority to an
incomplete floor.

The issued handoff uses the existing [static Havok lease](../../../physics/static-contacts/README.md)
for all nine shape owners in the stocked fixtures. It withdraws coverage on
an expired World view, cancellation or removal of any body and never issues
new World authority. The [cold native checks](../../../../../tests/integration/spatial/literal-grade-native.test.ts)
use the existing grounded controller to walk two genuinely different routes
across each successive owner. A moved collider or missing landing activates
nothing. These are live native contacts in a headless rendering fixture,
not an ordinary player/Composer control, traffic simulation, browser storage
test or mobile performance result.

The [separate optical adapter](grade-display.ts) is used by the ordinary
**Graded road survey** tool after its explicitly approved writes and by
Continue. It accepts either the exact independently checked free apron or
the full grade receipt and applies those owner transforms to the same
verified original Site output. Missing or orphan stock does not become an
unmodified landscape. The adapter does not activate this native handoff
or add driving/walking to the browser view.


A [protected retained crossing](../../../composition/transport/README.md#preserve-a-separately-retained-lower-road)
uses one complete indexed Site instead of the detached signed page. The
same [clearance measurement](clearance.ts) clips both streams to the
bounded window and keeps the traffic volume available below the new
stock. Its [clearance policy](clearance-policy.ts) certifies closed inclined
shells in both streams and passes the same protected volumes to the
independent support solver. Its declared window-side override is for a
complete original Site, not a wider grant to inspect a detached page.


For an explicitly reviewed region where no pavement exists yet, the
[ground-only excerpt](streams.ts) keeps the same independently attributed
optical and native corner alignment without requiring an already paved
face. It still advances the complete ownerless solid ordinal and copies
only actual indexed ground. This is used by the bounded
[regional bearing preflight](../../../composition/site/README.md#reviewed-unpainted-bearing-preflight),
not the existing road-source permission model.
