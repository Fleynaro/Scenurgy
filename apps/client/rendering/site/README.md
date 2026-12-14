# Survey viewport

[Layered street source](transport/README.md) reads measured road and ground triangles from one retained Site and one authorized exterior port without modifying the journal or player.

[Rendering](../README.md) · [Construction stock](../../../../asset-packs/settlement/builders/site/README.md) · [Worker projection](../../compute/site/README.md)

The player uploads completed material batches through [openSiteView](index.ts). Each Babylon mesh retains its source triangle table, and picking looks up the actual hit's owner and local part. The [daylight projection](../atmosphere/README.md) supplies the sun, moon and hemispheric fill. Shadows are cached between significant solar rotations. Lamp finishes brighten through dusk without inferring an electrical state or adding a light per lamp. The backdrop only receives shadows. Metre-space [surface detail](surface-detail.ts) adds filtered grain to exposed soil, timber and water. All finishes, native buffers, input listeners, resize observation and render loop belong to the returned lease.

A near view with the installed [woodland/v5 finish](../../../../asset-packs/settlement/builders/site/README.md#open-woodland-sprays)
also filters the shared leaf material's albedo. This includes understory
on that same slot. The pigment uses integer harmonics of the earth phase
so adjacent signed blocks agree. It changes neither triangle coverage nor
opacity and adds no material batch, texture or cutout. Unkeyed and far
views keep the original leaf shader.

[Batch upload](batch-upload.ts) binds one set of owned indexed streams to
one PBR mesh; [display fingerprinting](display-hash.ts) covers every stream,
material slot and ordered face range, but not the live world transform.
[Road standby](transport/README.md#prepare-one-disabled-display) borrows
both operations. It is not connected to the player or the window scheduler.

An extendable survey host can opt into `frontier.rasterCuts` (Vite host:
`VITE_SITE_RASTER_CUTS=1` at dev/build time). **Off by default.** This is a
render option, never a World command or worker feature. [Edge subdivision](raster-edges.ts)
interpolates existing dry ground and bank edges within each owner to avoid
unequal endpoint rounding after projection. No skirt, bridge, lift or new
material. Dry display triangles and highlight indices may increase. Return
the original provider interval to selection; [resident sight](resident-sight.ts),
native cooking and replay identity read the untouched provider geometry.

The [optional staging budget](raster-budget.ts) totals up to 512 KiB of
additional charged arrays, ranges and alias/witness allowance per owner,
within the existing signed page admission. Too large or unavailable keeps
the original draw. Reuse checks both source and projected bytes before a
parked display can return. See the [reversal and tamper checks](../../../../tests/integration/assets/site-turnaround.test.ts)
and [isolated optical comparison](../../../../tests/browser/site-coverage.spec.ts);
those samples do not establish universal seam closure or phone throughput.

[Signed river flight](../../../../tests/browser/site-frontier.spec.ts) at
820 × 560, seed 127, Chromium/SwiftShader with a cloud-VM gamepad shim:

| View (signed centre) | Retained + active earth/water triangles, off → on | Added retained / active triangles | Charged retained / active bytes |
| -------------------- | ------------------------------------------------: | --------------------------------: | ------------------------------: |
| Entry (1, 2)         |                          8,528 → 11,636 (+36.44%) |                       300 / 2,808 |               265,840 / 734,242 |
| West (−2, 1)         |                         10,098 → 13,286 (+31.57%) |                       300 / 2,888 |               265,840 / 892,556 |

Read `frontierSurveyCutBytes` and `frontierWindowCutBytes` on the active
status element (and the corresponding `…CutFaces`). These are incremental
lease charges for copies, ranges and metadata allowance, not heap, parked
storage, GPU use or frame time. Across **all** active signed materials
(excluding the survey) the increase was 5.04% and 4.85%. The original
window signatures and water streams matched. Save, close and cold return
restored the west camera, all measured earth/water vertices and indices,
26 native bodies, charge and revision; paused image differences were confined
to the upper-left HUD. Replaying both captured earth streams unlit under
the **original** matrices recovered one of four samples at all 18 entry and
50 west candidates. The live west camera alone is not a paired comparison:
holding W has variable travel. Off-lattice road cuts remain outside this fix.

The presentation floor is a non-pickable shadow catcher. Its outer edge blends into the same horizon as the sky. During signed flight the floor is hidden; retained and newly acquired survey finishes both use the currently displayed [horizontal footprint](../atmosphere/horizon.ts). The first lamp may arrive in a later block. Breaking or closing a projection does not alter stored street power or World weather.

[Signed shadow handoff](signed-shadows.ts) reuses the survey's depth texture. The display owner marks a successful G swap, then the first render gathers enabled, visible casters in the new render-local footprint after retiring the previous window. A pending worker packet cannot replace the caster list. Transparent glass and water do not cast opaque signed silhouettes. Ownerless ground, banks, paths and wheel tracks on sheet-only pages still receive cast shadows but do not self-shadow through neighbouring filter taps. Mixed pages and owned surfaces remain casters. The sun fits the window diagonal and measured vertical extent, and one depth capture is requested even for a paused clock or an equal-sized neighbour. Exit restores the original list and its original aperture, independently of the current camera.

The compact (1,024 px) map accepts at most 160 pages and 131,072 triangles. The wider (2,048 px) profile allows 240 pages and 262,144 triangles. Empty or over-budget displays retain sunlight and sky but disable this depth pass entirely rather than using an order-dependent subset or a stale map. [Native tests](../../../../tests/integration/settlement/site-signed-shadows.test.ts) check both triangle thresholds, real page pressure, hidden and retiring geometry, rejection, coalescing and exact restoration using Babylon's NullEngine. The [player replay](../../../../tests/browser/site-frontier.spec.ts) exercises the actual WebGL flight and independent native contact counts. These are resource ceilings, not hardware timing guarantees.

Before extension, a [survey rim](survey-rim.ts) softens distant ground, river and canopy edges in a shallow **Free flight** view from inside the survey. At least 18 m or five cells around the eye (whichever is larger) stay clear of this extra blend. Pitching toward the ground or leaving the survey fades it out. Orbit, walking and external inspection show the underlying finite boundary. This optical treatment creates no new terrain, native contact or ownership. A displayed signed window always takes precedence; reset and exit restore the finite view.

Drag to orbit, scroll or pinch to zoom, and right-drag to pan. The canonical side and top views use orthographic projection. Object framing uses the extents of the emitted stock. Asset IDs, camera focus and row-strip order have independent lifetimes.

The initial [perspective fit](framing.ts) uses every transferred skyline
vertex. If the bootstrap resize already measured that exact viewport and
orbit, the viewer does not scan it again before the first draw. A 0×0
attachment keeps the fallback fit; a genuinely changed aspect refits.
The [cold Standard survey work probe](../../../../tests/integration/generation/site-initial-framing.test.ts)
observes 407,176 → 203,588 vertex visits on its visible wooded settlement.
The same camera aperture and geometry reach CPU render submission. This
does not measure WebGL shader readiness, GPU presentation or handset latency.

In free flight the [inspection reader](inspection.ts) resolves each material-local face to its placed owner and outlines that owner's measured extent. A landscape pick highlights the selected surface range. Grid cells retain the survey's corner origin. Hit and placement coordinates use the centred, Y-up viewport frame, including the actual offset and rotation of paired stock.

## Walking and sight

[Directed walks](inspect-course.ts) use a separate inspection lifetime on the explicitly installed [course edition](../../../../asset-packs/settlement/specialists/course/README.md). Each proposal transfers one complete near page from the current worker. Babylon's NullEngine hosts transforms only: no WebGL context, substitute contacts or viewer bodies are used for that challenge. A real Havok V2 scene, mesh cooks, ray witnesses and capsule traversal are mandatory. Its lease ends after the final rehash and terminal recheck. Committed and recovered requests then pass through the same renderer as any other grant. The [browser proof](../../../../tests/browser/site-course-deployment.spec.ts) deliberately removes the native backend on a fresh tab; the saved receipt alone cannot reopen the scene.

[Grounded exploration](traversal.ts) is a separate, on-demand player mode. Use **Walk on ground**, WASD or the four touch controls to move, and drag to look. **Inspect ahead** traces a bounded ray from the actual first-person eye. Returning to orbit clears held input and restores the inspection camera. Native allocation and receipt extraction have explicit lifetime fences; disposal releases controls, query capsule, bodies, shapes, camera and listeners.

[Surface readback](physical-surfaces.ts) checks the full reference-detail row receipt and stock membership against the committed site, then selects the pack-declared solid and opaque triangles independently. Rigid glazing blocks a body while the sight ray can reach the surface behind it. Water contributes visible surfaces without supporting the actor. A distance-bounded forward ray tests actual front and back faces and reports the nearest opaque construction surface. This is a local inspection result; character recognition, disclosure and persistent observations belong to the perception system.

[Native ground](native-ground.ts) installs every eligible solid in the dedicated, right-handed Havok scene. The existing [grounded controller](../../physics/traversal/README.md) performs an upward support-normal check and upright capsule sweep at each fixed input step. Starting at a nominal entrance or road is only a proposal; native support, slope and clearance determine which pose can be used. The complete survey bounds determine the movement domain. A foreign body, missing coverage, cancelled lease or retired backend revokes local readiness. Very large realizations above 600,000 source triangles and incomplete or reduced-detail strips retain orbit mode. This viewer measures local contact from the committed recipe at activation; a separately pinned durable collision asset is a different World contract.

For [measured stairs](../../../../asset-packs/levels/site/README.md#discrete-stairs-inside-a-host),
the near receiver partitions the host's original indexed triangles into
lower and upper contact bodies per flight. These are not extra surfaces:
the lower landing and first tread keep the host's support identity, while
higher steps, risers and the receiving landing have a lease-local identity.
Sight still resolves the host and exact part. A rigid local Y origin keeps
the native cooker's quantization aligned to the selected floor module.
The [controller](../../physics/traversal/flights.ts) rehearses each rise in
both directions with no special case for a room, style or asset pack.

![The same one-metre crossing from orbit and a grounded camera](crossing.jpg)

This production Chromium capture uses site edition 1.2, seed 92, an 11 × 11 survey at one metre per cell and 4 m relief. The director pinned two lamps at (1,5) and (9,5), required a pedestrian connection and painted a three-cell water barrier across columns 4 to 6. Only the seven stations between the lamps were open for paving. The [test](../../../../tests/integration/settlement/site-exploration.test.ts) supplies the corresponding input and walks to the far approach with real contacts. The camera in the second view faces along the span from the near approach. A successful ground-grid witness alone does not certify every capsule sweep.

The [native and optical readbacks](../../../../tests/integration/settlement/site-exploration.test.ts) walk the capsule through a doorway and across a real constructed bridge, probe adjacent open water, check wall occlusion, glass transmission and incomplete-survey refusal. Run `npm exec vitest run tests/integration/settlement/site-exploration.test.ts`.

[Regional contact handoff](frontier-contact.ts) cooks checked solid faces into unbound shapes
in a private Havok V2 scene. Bounded origin changes move static bodies, not signed-world
Float32 vertices. Each candidate needs a complete 5×5 signed block set plus the retained
survey if it overlaps. Certification excludes an outer station of unknown incident cover.
An independent signed-field readback requires actual indexed wet vertices, non-solid river
stations and supporting roads, probing the old hub, both halves of the cut and the new hub.
A 3 cm half-ray cannot reach 4.5 cm lower earth if the road disappears. A native failure
withdraws the candidate and rebinds the previous set before returning. Stamps expire on
handoff and shutdown. Exposed coverage describes a static contact query, not a guarantee
of arbitrary route reachability.

A dry seam also checks the exact terrain owner at the old station and the correct signed
block on both missing half-arms and the new station. Up to eight extra native rays straddle
the centreline and the outer lane rims at the two arm midpoints, only on handoff and only
for fully covered road seams. These finite rays check the actual native cook and placement,
not arbitrary sub-triangle cracks. Independently, the [indexed seam check](../../../../asset-packs/settlement/builders/site/frontier-support.ts)
covers both lanes of each dry approach from the old hub rim to the new one. Its result
is computed once per newly prepared signed block and required alongside the native
measurements before admission. Neither check promises arbitrary moving-body clearance.

Ordinary drawn streets also keep their real through-edge at a cut between two
independently supplied exterior pages. In an unpaired, dry signed window, the
[native basis](frontier-basis.ts) applies the derived street's existing integral
metre phase to both exact contact streams. It reuses the newly decoded native
scratch and leaves the signed transfer, indexed display and World archive
unchanged. Only a common issued road outlet and the same dry grade admit the
extra owned probes. The old bank, spring and derived avenue policies remain
unchanged; no new connection between different ports or route permission is
inferred. The [native cut regression](../../../../tests/integration/spatial/ordinary-road-page-seam.test.ts)
tests both origins and both signed axes, and checks that a missing half on
one page rolls back without losing the previous independent owners.

[Cold district regressions](../../../../tests/integration/settlement/site-holdout-seam.test.ts)
open four independently generated river districts with installed transport and buildings.
Removing one half-arm triangle from physical contact while retaining its exact visible
positions and indices must retire the new binding and restore the old one. A complete road
with the wrong owner and a 0.125 mm corner notch between probes are rejected too.

[Havok checks](../../../../tests/integration/settlement/site-frontier.test.ts) take a real
upright sweep from the old road onto the new arm and back in both axis orientations, reject
a flooded placement, deliberately reclassify the path as non-solid paint, then check denial,
rollback and body release. This contact scene does not teleport the player's local walker.

## Extending a survey

Use **Free flight → G** (or **Extend terrain** on the touch panel). The
[regional flight lease](frontier-range.ts) pins the verified request, survey, catalogue and
World generation before asking the existing worker for any signed block. It extends only
real admitted outlets; named streams are optional. It does not convert a local placement
into an infinite zoning rule. An unsupported outlet (e.g. a bridge aimed down a river
without a dry bearing) displays its refusal instead of publishing part of a neighbourhood.

Leaving G also retires a native activation before the first regional Worker
request. The next G in this display waits for the earlier survey/Havok opening
or its existing optional-backend deadline; superseded waiters never allocate
a native scene. Platform WASM initialization itself is not abortable. An
instance that arrives after refusal is disposed without joining the newer view.
The [single-Worker lifecycle regression](../../../../tests/integration/player/flight-window-lifecycle.test.ts)
holds a real native startup, then checks two disjoint remote terrain windows,
a late signed reply, eviction, and exact indexed view/physical seam readback
on Continue. It exercises renderer demand, not real-time flight, GPU memory,
or mobile performance. Run the test with `SCENURGY_FLIGHT_TRACE=1` to print
measured page charges and separate Worker transfer totals for warm and cold reads.

A signed handoff also moves the [finish frame](../finish-frame.ts). The soil, timber, water and stone projections each have their own oblique axes and frequencies. The CPU reduces their offsets to 2048-cell periods in double precision, plus separate water and sediment phases. Only the small offsets reach the shared materials. Using an absolute world position in a shader loses fine grain on distant blocks; sampling the rebased position alone makes ripples jump when the window moves. The [phase tests](../../../../tests/unit/finish-frame.test.ts) cover 256 signed handoffs and independent observers. The [WebGL comparison](../../../../tests/browser/atmosphere-review-scene.ts) moves the camera and swatch together, then compares the same physical rays, a deliberate change of logical location and an exact return. It exercises both axes, diagonal rebasing, non-integer pitch, lattice wrap and remote views. No stock geometry or journal edit is involved.

Each finish contributes its own fixed shader define, in addition to the shared horizon define. The plugin name alone is not a cache key for a composition. Reusing a shader across incompatible uniform layouts made an otherwise valid field lose its foliage and lamp draws. The mixed-material test now keeps the views live together: four textured swatches and a plain finish must all differ, while the ordinary stone preview must match the same material at the unshifted origin. No origin, seed or owner creates a shader variant.

The vertical [survey cut](signed-sections.ts) is visible in the finite inspection. Once adjoining ground is **displayed**, that cut is internal. Keeping it in the draw used to leave a dotted outline through the new field. Only the original unowned earth section's triangle slots collapse, in a display-only index copy. Other surface and stock face numbers remain stable for picking. Signed rebases require no further uploads of this copy. Reset or exit rebinds the original indices. No worker packet, source fingerprint or native shape is replaced. [Ray tests](../../../../tests/integration/settlement/site-signed-sections.test.ts) check the side and every dry/wet station through that transition.

The entry pose stays still during first admission. Afterwards, each 8 × 8 station block
has a local origin; the shared [directional window](../../terrain/generation/flight-window.ts)
retains overlaps, fences reversals and stages a complete 5 × 5 replacement before the
native handoff. Only a successful handoff installs display offsets. The charged ceiling
is 3 MiB of measured input and mesh arrays per block, with 25 displayed, up to 25 staged
and one retiring job. This accounting does not measure opaque GPU or Havok allocations.
The retained survey, the worker pool and the shared finishes have independent lifetimes.

Exit flight before **Save checkpoint**. Continue, enter free flight and press **G** to
restore the signed focus, heading and eye against the identical source witness. A reset
discards that bookmark. A bookmark cannot admit a plan, move an actor or create a second
World revision. The [player replay](../../../../tests/browser/site-frontier.spec.ts)
checks the original and signed indexed streams, native counts, camera, World identity,
worker shutdown and refusal independently of the pack's numeric fixtures.

A [signed bookmark](../../../../tests/integration/assets/site-edge-bookmark.test.ts)
must fit the same two complete rings as a live request. The half-open block domain
admits centres −2,147,483,645 through +2,147,483,644 on either axis. Revisits project
the already authorized survey into fresh page geometry; they do not extend the
World journal or grant a new district.

### Bank contacts at a signed spring

Havok may report a nonincident triangle at a shared dry corner when two
almost planar faces are baked together. On fixed, short vertical probes at
the original XZ, the height error was as much as 10.5223 mm, although all
incident faces in the indexed draw were coincident. In six cases the
reported face's quantized plane, extended to its fourth, nonincident corner
(barycentrics a permutation of −1, 1, 1), predicted both the native height
and normal. Separating earth from stock and changing ray length did not
remove these errors. This is observed behavior of this pinned build, not
a contract for the backend's mesh representation.

For an independently opened finite spring only, identify the dry stations
immediately adjacent to each new wet station, including diagonals. The
[pack](../../../../asset-packs/settlement/builders/site/tributary-support.ts)
marks their incident quads on _both_ sides of an address cut. The [local
cook](tributary-contacts.ts) partitions those exact near ground and bank
faces by their **geometric** edges. Duplicate vertices from a shading split
are the same position. No adjacent pair may enter one affected mesh. No
triangle is flipped, moved, inserted or discarded; each face retains its
block owner. Existing stock on the page stays together, once. Untouched
pages and retained surveys take their original path.

Each marked page is limited to 16,384 total contact faces, 9,216 marked
faces, 49,152 remapped vertices, four earth groups and one stock group.
Charge the original contacts, every remapped Float32 position and Uint16
index and a logical reservation of 4,096 bytes per new shape/body _before_
the first native cook. Use the smaller of the remaining page allowance and
1.5 MiB, not an increased global limit. The body reservation is accounting
policy, **not** a measured native allocation. An unprovable page refuses
rather than reverting to a combined bank or accepting an uncovered arm.
See [independent inventories](../../../../tests/integration/settlement/tributary-bakes.ts)
and the [cold native probes](../../../../tests/integration/settlement/site-tributary-native.test.ts).

### Resident identities and native evidence

The [handoff](frontier-contact.ts) seals each cooked block to the live, host-admitted field and its native scene. Overlapping windows may reuse that lease. Reopening the same serializable plan must obtain its own leases. A stale building cannot come back just because a new owner has the same seed and road addresses. An ordinary native swap also checks the exact window demand, not just the World lifetime. The window retains the candidate's paid shapes through the synchronous probe and rollback. On cancellation the host independently rebinds and remeasures the old window under a new query epoch; if that proof fails, it reports no native coverage. [Cold worker and Havok fixtures](../../../../tests/integration/assets/site-ordinary-admission.test.ts) exercise both a fresh and a parked window, including refusal to restore when the probe fails.

On the status element, `frontierResidents` is the complete declared count. `frontierPremises` counts installed structures in the active window only. `frontierDistricts` lists those actual owner IDs with a `measured` flag. A cooked owner on the outer rim is not labelled as a measured native hit until its bearing enters certified ray coverage. None of these fields publishes pending work. The [native receipt tests](../../../../tests/integration/settlement/site-regional-packet.test.ts) exercise same-street grant removal and explicit regrant on independent fresh and restored Worlds.

### One verified return in signed flight

Within the same G session the [display](frontier-range.ts) may keep the last
footprint for an immediate reversal. This is the other one of the scheduler's
two existing leases, **not** a history of visited blocks. Common cells stay
visible. At most 16 displaced cells and strictly less than 8 MiB of their
measured resource charges can stay parked. They leave the draw and pick map
and have no bodies. Staging another destination, cancellation, an oversized
tail, resetting G or leaving flight gives up that lease. A late verification
cannot publish after its ticket or World is retired.

A return rechecks the installation, complete signed source key, mesh ownership
and per-page stream digests. The private native seal binds every live shape to
this exact field, scene and engine. A new set of bodies still has to pass the
ordinary physical probes. A changed byte or disposed shape must not reactivate.
The [two-axis test](../../../../tests/integration/assets/site-turnaround.test.ts)
uses a recovered World, transferred worker packets, real Babylon meshes and
Havok. Fifteen displaced pages return without another worker call or upload,
but the new contact ray must hit a **different body** with the same live shape.

Status counters separate `frontierUnits` (active), `frontierParked` (inactive)
and `frontierPending` (including retiring jobs). Their sum, `frontierChargedUnits`,
is bounded by 51. `frontierParkedBytes` is a subset of `frontierBytes`, not
extra allocation. These are source/resource accounting bounds, not an estimate
of all driver or Wasm heap overhead. `frontierTurns` counts successful reversals
and `frontierReused` counts the displaced blocks reactivated by those reversals.

### Native walker handoff

An optional source controller in [frontier contacts](frontier-contact.ts) must
come from the exact retained layout and packet, not a serialized camera or
equivalent geometry. Entry, rollback and every new window remeasure native
support at the current centre translated between origins. An unavailable
cover, changed owner, changed height outside the existing endpoint budget,
or obstructed capsule rejects the transfer. Returning to the bounded survey
requires a separate native readmission; being outside cannot reset to spawn.
The [cold two-axis control](../../../../tests/integration/assets/site-carry.test.ts)
checks ordinary forward/backward steps, a cut while standing on the signed
road, rebase, cancellation and a refused long jump. This capability neither
opts the ordinary walker in automatically nor changes spectator flight.

[Walk windows](walk-window.ts) use the ordinary transferred block provider
and display lifecycle, but have **no spectator movement**. The original
physical controller remains authoritative during preparation. A full
native window is required before explicit departure. On a subsequent
rebase, held input may change directional demand, but consumes no distance
until the requested window is ready. It never banks steps for later.
The [two-axis carrier](../../../../tests/integration/assets/cross-on-foot.ts)
runs in the [real turnaround harness](../../../../tests/integration/assets/site-turnaround.test.ts),
including 124 pending ticks per wait, an independent spectator bookmark,
cancelled preparation and a late return from a different measured pose.

The [walking camera](traversal.ts) keeps an exclusive signed window
until the user cancels preparation or returns to certified survey support.
Completion of preparation alone never moves the observer. The explicit
[resident sight query](resident-sight.ts) checks current, enabled transformed
batches only; a nearer non-opaque mark must not hide an opaque owner behind
it. A successful [section switch](signed-sections.ts) excludes only the bare
exterior runs of that mesh, draw and bound index array from sight. A second
upload of the same source can still expose the wall. Check that receipt
_before_ returning to provider coordinates: optional edge subdivision can
change face offsets. This does not remove a triangle from physical queries.
See the [rebase/occlusion control](../../../../tests/unit/resident-sight.test.ts)
and [two-plane join and restore](../../../../tests/integration/settlement/site-sight-cut.test.ts).

### Grounded delivery budget

Only the explicit walk uses three page producers; the survey, spectator
and terrain retain their previous concurrency. This is not three workers.
An ordered carrier permits one dispatch (including source verification,
transfer and decode), overlapping a later receipt with earlier fingerprint
and host work. A cancelled queued cell cannot send; once sent, the page
stays charged through the real reply, pool failure or watchdog, and cannot
publish. A fresh session waits for that handoff to drain. The
[replacement control](../../../../tests/integration/assets/cross-on-foot.ts)
delays one actual transferred packet and reopens immediately. A second
delay while walking holds 37 opposing changes of direction before
the intended request. It earns zero movement or worker credits.

Two disjoint 25-page leases and one stale job still cost at most 51
reservations. More stale jobs hold the next proposal; only the most recent
one may survive. No increase to the 3 MiB per page or existing 8 MiB
transport budget. `frontierPeakRunning` counts producers including waits;
`frontierPeakChargedBytes` measures scheduled page charges and
`frontierReservationCeiling` conservatively adds the entire worker budget.
These counters do not estimate the original survey, graphics or Wasm
heaps, nor claim a physical-device frame rate. See the [disjoint cancellation
control](../../../../tests/unit/flight-window.test.ts).

On foot, `frontierLoads` counts charged page invocations while
`frontierTrips` counts [worker dispatches](../../compute/site/README.md#grouped-walking-transport).
Three pages may share one reply, but one missed source, a failed fit or
a cancellation may also change that ratio. Neither counter measures elapsed
time. In particular, do not extrapolate the synchronized three-address
control to natural frame scheduling.

### One private walking forecast

After one station pitch of **measured** travel in a stable bearing, the
[walker](walk-window.ts) may look one third of a block further ahead.
An adjacent target from that lookahead can use the same second lease as
a rewind. It may neither displace an explicit demand nor advance another
forecast. Short reversals keep their ordinary rewind, and an already
parked target never needs a speculative read. Survey, spectator and
stationary startup do not trigger this work.

Only the next window's new pages are prepared. Its disabled meshes and
unbound shapes never enter the active draw, pick or body sets. The same
16-page, strictly below 8 MiB inactive-tail limits apply. An oversized
inactive tail is dropped, not promoted or charged outside the cap.
The real supported position must independently request the transition.
The original source, hidden buffer fingerprints, owner/scene identities
and native handoff are then checked as on an ordinary reversal. During
that handoff coverage can still hold the walker. A competing turn or close
retains the transport charge until the old receipt actually settles.

`frontierForecasts` counts private attempts; `frontierForecastHits` counts
verified activations only. Neither contributes to the rewind counters.
The [walking trial](../../../../tests/integration/assets/cross-on-foot.ts)
delays a real transferred forecast, walks on the old bodies and checks
that even a fully prepared future does not change enabled or pickable
meshes or bound body identities. [Scheduler controls](../../../../tests/unit/flight-window.test.ts)
also exercise oversize, revocation, tamper, wrong turn and exit.

Issued exterior avenues use the same [integral metre phase](frontier-basis.ts)
as inferred approaches. The station and camera still name the original
world coordinates. Each unbound shape encodes the nominal block centre's
fractional remainder once; body placement then subtracts integral origins.
This avoids a native gap between separately quantized road owners. Matching
indexed surfaces alone are not evidence that a cooked crossing is intact.
No change is made to historical surveys without either route authority.
See the [native two-way circuit](../../../../tests/integration/assets/site-avenue-walk.test.ts).

### Retained Glass range presentation

The [initial glass upload](glass-ranges.ts) uses the recovered stock
[optical binding](../../../../asset-packs/settlement/builders/site/optics.ts)
to choose between a fully opaque Site finish and the ordinary 0.68-alpha
glass. Semantic transmission is not a shader opacity or a replication of
the supplier's gallery PBR. No label is parsed. Legacy draws remain intact.

Each transition costs one additional indexed subdraw. The original survey
reserves twice the shared Site owner limit and refuses excessive transitions
before allocating an engine. A mixed page keeps the original mesh, face
order and vertex buffers. One scene-owned MultiMaterial borrows the two
shared finishes. No change to contact meshes, uploaded worker buffers or
moving LOD handoffs is implied.

The [signed daylight pass](signed-shadows.ts) keeps that split through
rebasing. It checks the mounted draw, native index identity, submeshes and
live material routing once per handoff. The existing shadow map submits
only opaque ranges; transparent glazing is still solid to Havok. Each
opaque submission costs a page and the full mesh's triangles are charged
once. Invalid routing or a transparent depth pass defers the entire shadow
map rather than casting a false solid silhouette. This is a retained
surface policy, not a new signed building supplier or reflected imagery.

The [cold lorry check](../../../../tests/integration/assets/site-optics.ts)
uses Babylon NullEngine ray picks, verifies both material modes, original
face IDs, source bytes and single disposal. It is not a GPU pixel test.
