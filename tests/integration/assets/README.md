# Asset packs and runtime integration tests

[Integration suite map](../README.md)

Independent mesh, registry, light-map and authored asset checks. This folder asserts both procedural measurements and the mapping from retained asset recipes to runtime handles.

[Motorcycle registry checks](motorcycle.test.ts) verify cold replay, a left electric passenger outfit, three scaled tyre contacts, optional indexed optics and negative evidence. The [motorcycle gallery matrix](motorcycle-gallery.test.ts) compares 48 unpainted silhouettes, 144 typed builds and 128 additional field combinations. Run `npx vitest run tests/integration/assets/motorcycle*.test.ts`.

[Commercial buildings](commercial.test.ts) exercises cold replay through the installed registry. Indexed probes distinguish a transmissive street pane, open entrance and closed leaves at the three visual levels. The [site sweep](../../unit/commercial-crossings.test.ts) separately checks the route between the two towers through the contact hierarchy.

[Apartment buildings](apartment.test.ts) checks catalog selection, restored worker geometry, durable metadata budgets and cancellation. [Street entrances](apartment-openings.test.ts) probes the two perpendicular elevations, the index ranges of the glazing and both clear and closed contacts. They share an [independent district](apartment-fixture.ts). Run `npx vitest run tests/integration/assets/apartment*.test.ts`.

The [industrial district](industrial-fixture.ts) reuses the apartment catalog and gives the hall builder a separate job and operation. [Registry tests](industrial.test.ts) check admission, pinned worker replay, support and LOD costs. [Opening tests](industrial-openings.test.ts) measure the loading gates, damaged panes, an elevated transfer between offset halls and real holes through the upper slabs. Run `npm run test:builder -- --provider industrial`.

**Representative test:** [asset-registry.test.ts](asset-registry.test.ts). Run the group from the repository root with `npm exec vitest run tests/integration/assets`.

[Floor placement](floor-placement.test.ts) checks directed relations and exclusion zones against transformed stock, including reversed registration order and partial evidence.

[Site geometry](site-geometry.test.ts) independently reads the union of both detail levels from transferred indexed vertices and compares it with the prepared local bounds for all 18 stock forms, all quarter turns, and one- or ten-metre surveys with off-centre placements.

[Native site entrances](site-frontage.test.ts) reconstruct both pavement rims from the final indexed ground, door and bay surfaces on two cold mixed sites. They install the complete [near-tier contacts](../../../apps/client/rendering/site/physical-surfaces.ts) in one Havok scene per seed. Short rays check centre and edge support, and upright sweeps follow the approach both ways, stopping clear of closed doors and parked vehicles. An isolated bay retains its own pad but gets no imaginary road. Run `npm exec vitest run tests/integration/assets/site-frontage.test.ts`. This is exterior contact evidence, not an indoor passage or vehicle maneuver.

[Cold site streaming](site-streaming.test.ts) commits mixed services on opposite banks, reopens the journal, then compares both current site detail levels through the client compute pool and a [local worker transport](site-transport.ts) with real transferable buffers. Tests for an optional catalog can pass an independently linked worker installation to the same transport without activating it in the player. SHA-256 over each owner, material and part's indexed vertex stream checks winding, position, normal and colour through strip retries, without depending on draw order or vertex numbering. The 5 MiB worker-page cap is not a bound on the joined scene, GPU memory or phone frame time. Run `npm exec vitest run tests/integration/assets/site-streaming.test.ts` separately from browser and device checks.

The [Arclight cruiser tests](arclight.test.ts) open the installed pack through the public asset registry. Transverse slices count the actual engine outlets and bow prongs. A dorsal ray measures the surface revealed by the sliding flight bay covers. The 100-assignment matrix measures indexed hull lengths and bilateral beam extents for both parameter extremes and off-grid lengths. Separate cases cover repeatable geometry, bound liveries, light and detail controls, cancellation and resource limits. Run `npm run test:builder -- --provider arclight` or select one case in the [builder fixture catalog](../../../tools/provider-fixtures/README.md).

The [Venator probes](venator.test.ts) share [indexed geometry measurements](starship-probes.ts) with Arclight. They check the paired towers, eight engine faces, deck openings, support geometry and resource budget in the [second cruiser family](../../../asset-packs/star-wars/spacecraft/ships/venator/README.md). Run `npm run test:builder -- --provider venator`.

The Providence fixtures measure the flagship silhouette, lateral hangar, construction and variations. Run `npm run test:builder -- --provider invisible-hand`. [Invisible Hand probes](invisible-hand.test.ts) · [Builder](../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/README.md)

The [Millennium Falcon probes](millennium-falcon.test.ts) check the shape, machinery, construction and variants of the [YT-1300 freighter](../../../asset-packs/star-wars/spacecraft/ships/millennium-falcon/README.md). Run `npm run test:builder -- --provider millennium-falcon`.

The [Death Star cases](death-star.test.ts) measure the polar span, equatorial recess, exposed framework, independent dish travel and collision clearance. Run `npm run test:builder -- --provider death-star` to check these controls and replay in a fresh registry.

The Republic Gunship LAAT/i fixtures measure the visible tandem cockpit, downward wing slope and both dorsal and flank pods. Rays test the boarding deck and opening through both flanks against the complete mesh and kinematic collision primitives. The 100-assignment matrix covers fractional dimensions, all liveries, paired pods and running lights. A separate case reopens a serialized recipe and checks the transformed deck and extents. Run `npm run test:builder -- --provider laat`. [Gunship probes](laat.test.ts) · [Ship geometry measurements](starship-probes.ts)

The [Munificent probes](munificent.test.ts) check the split forward shell, transverse wings, paired fins, machinery, construction and seeded refits of a [repeatable frigate class](../../../asset-packs/star-wars/spacecraft/ships/munificent/README.md). Run `npm run test:builder -- --provider munificent`.

The [Imperial Star Destroyer tests](star-destroyer.test.ts) measure hull sections at lengths of 800, 1,793 and 2,400 m across three detail levels. Rays distinguish the command windows from their frame, each sensor dome and the seven stern outlets. Separate probes compare the two hangar doors with collision geometry at 0%, 50% and 100% travel. A 1,353 m ship checks recipe restoration and four lighting combinations. The last case checks resource limits and cancellation. Run all five with `npm run test:builder -- --provider star-destroyer` or inspect the [browser views](../../browser/star-destroyer.spec.ts) separately.

The [Imperial inspection tests](star-destroyer-refit.test.ts) compare the Models refit with the retained worker at all three levels. They trace the stepped decks, recessed side lights, bridge and open keel through actual surface ranges, check all 62 part IDs and exercise scale, seed, shutters, density and both lighting circuits. Run them with `npx vitest run tests/integration/assets/star-destroyer-refit.test.ts`.

The worker registry test loads four cruiser designs, the YT-1300 freighter, the Death Star battle station, the LAAT/i gunship and the Munificent frigate alongside a second setting. It distinguishes all three named subjects from their repeatable classes, checks part types, materials and attachment contracts for custom YT-1300 and Imperial recipes and a fractional-length Munificent and rejects cross-type queries. A foreign manifest digest leaves each operation unlinked. The test also reopens recipes from versions 1.0.0 through 1.6.0 and compares their far-LOD buffer digests. The delayed-registration test checks cancellation during linking. [Star Wars catalog fixtures](arclight-catalog.test.ts)

The [automobile tests](automobile.test.ts) install the [Vehicles pack](../../../asset-packs/vehicles/README.md) in a separate setting and check catalog linkage, detached replay, resource limits, cancellation, optical transmission and support poses against measured ground patches. The gallery case builds every preset. Four additional seeds drive 100 independent control combinations at rotating levels of detail. The [glazing test](automobile-cabin.test.ts) matches oppositely directed edges across materials above the body joint. The [wheel probes](automobile-wheels.test.ts) measure tread and flange dimensions and cast rays through the spokes to the brakes. Run `npm run test:builder -- --provider modern-car` or use the [fixture selectors](../../../tools/provider-fixtures/README.md) to isolate a case.

The [residential tests](house.test.ts) install the [Buildings pack](../../../asset-packs/buildings/README.md) in an independent district and open its pinned worker. The `house/openings` fixture uses [shared triangle probes](starship-probes.ts) to compare street-side and interior hits on the same pane, distinguish the frame, measure the foundation and compare three levels against sealed physical contact data. Shutting the front door supplies a negative clearance control. Run `npm run test:builder -- --provider house` for that case, or `npm exec vitest run tests/integration/assets/house.test.ts` for discovery, cold replay, forged recipe, scope, cancellation and budget cases too.

[Human](human.test.ts) opens the pinned [character provider](../../../asset-packs/characters/README.md) in a rehearsal setting. The probes cover the three measured LODs, hit ownership, sparse face actions, joint coverage with and without garments, bad inputs, cancellation, restoration and every gallery preset. Run `npm exec vitest run tests/integration/assets/human.test.ts`.

The [modular truck matrix](truck.test.ts) exercises exact pack pins, truck and trailer support evidence, a lifted pusher, stable replay, a previously failing crew-cab seal and direct optical probes. Run `npm run test:builder -- --provider modular-truck`. See the [provider guide](../../../asset-packs/vehicles/trucks/README.md) for fitting rules and the complete workbench matrix.

The [freight gallery sweep](truck-gallery.test.ts) builds all 48 assignments at each of the three levels. A monochrome coverage mask rejects colour-only duplicates. The test also checks attribution, metadata counts, shrinking vertex and index streams, a shallow mixer with maximum pitch and a single-tier trailer. Run `npx vitest run tests/integration/assets/truck-gallery.test.ts`.

The [passenger bus harness](bus-fixture.ts) links the exact vehicle family in an independent setting. [Bus tests](bus.test.ts) compare signed pivots, supports, semantic ownership, transfer costs and budget failures. [Opening probes](bus-openings.test.ts) cast opposing rays through the bus at each LOD. Run `npm run test:builder -- --provider passenger-bus`.

The [ship suite](ship.test.ts) checks the [marine provider](../../../asset-packs/vehicles/ships/README.md), restored worker recipes, actual aperture and glass hits, native Havok sweeps, and near-only room geometry. The [gallery matrix](ship-gallery.test.ts) verifies 48 distinct opaque silhouettes, decreasing triangle/vertex/byte counts at all levels and a separate wing-assisted freight trimaran. Run `npx vitest run tests/integration/assets/ship.test.ts tests/integration/assets/ship-gallery.test.ts`.

The [civil aircraft suite](aircraft.test.ts) installs the [airframe provider](../../../asset-packs/vehicles/aircraft/README.md), checks replay through the bundled worker and probes posed ports, indexed contact vertices, opaque doors and glazing at every detail level. Run `npx vitest run tests/integration/assets/aircraft.test.ts`.

The [bus gallery matrix](bus-gallery.test.ts) builds 48 complete inspector assignments at three levels through the real [provider](../../../asset-packs/vehicles/buses/README.md). It compares opaque silhouette masks, continuous triangle ownership, physical inventory and declining face and byte counts. Run `npm exec vitest run tests/integration/assets/bus-gallery.test.ts`.

The [exit and leaf probes](bus-egress.test.ts) check individual release handles and emergency glazing across two levels of a coach. They also measure the clear width of folding and telescoping doorways at three detail levels. Run `npm run test:builder -- --provider passenger-bus` for the complete fixture.

The [apartment fixture](apartment-fixture.ts) prepares registered residential sections. Its [entry and optical probes](apartment-openings.test.ts) inspect two perpendicular public approaches, support, contacts and blocked alternatives.

The [aircraft showroom matrix](aircraft-gallery.test.ts) projects every civil preset through one opaque card camera and checks unique silhouettes, stable part inventories, range partitioning and strictly smaller buffers for every coarser level. Two independent combinations cover a three-tier electric floatplane and a ducted tilt freighter. Run `npx vitest run tests/integration/assets/aircraft-gallery.test.ts`.

The [rail fixture](train-fixture.ts) links the [train pack](../../../asset-packs/vehicles/trains/README.md) to an independent setting. [Registry and geometry probes](train.test.ts), [glazing rays](train-optics.test.ts) and [48 editable presets](train-gallery.test.ts) cover rolling stock, contact and transfer evidence. Run `npm run test:builder -- --provider modular-train`.

[Humanoid species](species.test.ts) shares the [rehearsal catalog](character-fixture.ts) with the human checks. It compares clothes and exposed claws on a three-way blend, casts first-hit rays, verifies the extreme growth budget, exercises replay attacks and tests 1.1 pins against the original geometry. Run `npm run test:builder -- --provider species` for optical and budget cases or `npx vitest run tests/integration/assets/species.test.ts` for the full group.

[Species gallery](species-gallery.test.ts) validates and builds all 36 [presets](../../../asset-packs/characters/species/gallery.ts) at three detail levels. It checks decreasing triangle counts, skinned meshes, finish roughness and the facial channel count.

The [signed group control](site-group.test.ts) replays the same 55 addresses
through the individual and grouped transports, with every geometry stream
checked against direct construction. Five 25-block windows move along X
through 1, −1, −2, 0 and 1. After overlap the bursts contain 25, 10, 5, 10 and
5 owners. Prearranged groups of up to three produce 22 worker dispatches
including the cold open instead of 55. This is a deterministic transport
check, **not** a wall-clock benchmark. The independent
[two-axis native run](site-turnaround.test.ts) allows real completion
order to vary and compares the counter with actual sends.

[Signed avenue readback](site-avenue.test.ts) creates two [new opt-in Worlds](site-avenue-world.ts),
one west of the survey and one a million stations east. It compares the
unchanged closed assignment, checkpoints, relinks the providers in reverse
order, and reads every occupied street or parcel page in both orders through
the transferred worker protocol. Corrupt or unauthorized witnesses must not
advance the journal. Run `npm exec -- vitest run tests/integration/assets/site-avenue.test.ts`.
These are explicit installations, not bundled browser or native checks.

[Street support](site-avenue-support.test.ts) checks the preceding two
Worlds at the original outlet and on signed pages. It requires full split
lanes on **both** sides of each junction and at a separate page cut. The
[shared corner edit](../settlement/dry-cuts.ts) removes 0.125 mm while
leaving the centreline unchanged. Pairing a good draw with that contact or
the converse must fail. A real Havok preparation refuses both cuts without
binding new bodies or retiring a valid shape. These are preflight checks,
not evidence of a completed actor journey.

[Native street circuit](site-avenue-walk.test.ts) carries a real local walker
from the west World over its original street and entire two-ended signed
branch, then traverses the circuit the other way before returning to the
local scene. It checks ownership, position, pavement height and tick transfer,
including 44 handoffs, 220 evictions, 157 recooks and both junction failures.
The direct short rays preserve the original failure at world X −73.402 m,
Z −66.650 m and the two neighbouring owners. Run
`npm exec -- vitest run tests/integration/assets/site-avenue-walk.test.ts`.
This uses real Havok with a null renderer, not a phone or frame-time trial.

[Remote support](site-avenue-remote.test.ts) chooses the first consecutive
perpendicular owner cuts inside one resident window of the cold east World.
It makes that choice before reading the surfaces. Two independent scenes
receive the same 25 pages in opposite orders. A new traveller starts only
on already verified remote support, traverses the turn and walks back
without resetting. A shortened lane on any of the four signed approaches
must not disturb their current pose. This is not a journey over the
million-station gap or a camera teleport between surveys.
Run `npm exec -- vitest run tests/integration/assets/site-avenue-remote.test.ts`.

[Paired route transfers](site-connector-worker.test.ts) use [independently
installed readers](connector-transfer.ts) for the west and south Worlds.
They compare local batches and each selected signed block after recovery,
including all street pages, every plot's center and a repeated cold read.
The worker scheduling adapter is local; buffer ownership, packet digests,
pool admission and worker-side verification use the real implementations.
Copies, missing authority, foreign locks, altered arms and DTO flags cannot
produce a paired transfer. No bundled edition, physical crossing or browser
is exercised. Run
`npm exec -- vitest run tests/integration/assets/site-connector-worker.test.ts`.

[Paired support](site-connector-support.test.ts) places the nearest marked
station four cells inside the survey, then reopens the two cold Worlds
through those same transfers. It preserves both directions of every arm.
A [station-side cut](../settlement/dry-cuts.ts) uses the incident triangle's
centroid, not the first equal rim coordinate. Removing the final 0.125 mm
at one corner on the inward half immediately before the outlet must fail
for each axis, even if **only** the opaque or **only** the solid stream is
deficient. Real Havok shapes are prepared without publishing bodies.
This is not a walking or presentation trial.
Run `npm exec -- vitest run tests/integration/assets/site-connector-support.test.ts`.

[Owned-plan circuits](site-connector-walk.test.ts) and the original west
trial use a [single traversal harness](site-street-walk.ts). Each paired
World first rejects a visitor carrying equal plan bytes but no ownership
of the measured survey, even when both sessions share one exact mesh.
A newly admitted actor then starts on its own survey, walks the inferred
arm, both signed junctions and the home leg, and walks the loop in
reverse. Every rebase checks the measured actor and its tick. Short rays
separately probe both shoulders and the centre of the old inward arm.

These are independent trips, not one longer path. At 4.3 m pitch and
41 analogue steps per station, west covers 1,427.6 horizontal metres
(13,612 ticks, 44 handoffs, 220 evictions and 157 recooks); south covers
1,376 horizontal metres (13,120 ticks, 40 handoffs, 200 evictions and
143 recooks). The original unpaired west control retains its own exact
13,120 ticks, 44 handoffs, 220 evictions and 157 recooks.

Each paired World was issued through the compute transport. Native pages for
these circuits are constructed directly from the single recovered
projection. These are actual null-renderer Havok sessions, not browser
frame-time, display publication or mobile measurements.
Run `npm exec -- vitest run tests/integration/assets/site-avenue-walk.test.ts tests/integration/assets/site-connector-walk.test.ts`.

[Standard frontier compute](site-frontier-compute.test.ts) holds actual terrain
work while the production spectator prepares its Havok window. It checks
single-worker admission, exact signed-source rebind after another reader,
late-miss retirement, and an unchanged return to the original displayed meshes.

[Indoor fracture checks](level-interior-fracture.test.ts) exercise real sills,
decks and independent glazing. For a separate **opt-in** survey, run
`npx vite-node tests/integration/assets/level-interior-fracture-sweep.ts`.
The [survey](level-interior-fracture-sweep.ts) is not a Vitest input. It builds
all 267 Star Wars Levels presets at three LODs and performs a real local edit
and re-pick on each of 94 cards. It checks 801 session admissions and also edits each of
the nine full-detail assembly presets beyond the ordinary single-edit
ceiling: Theed Palace, Jedi Temple and Invisible Hand. Every preset must
work at its default. The survey prints the exact full-size face count and
number of updated triangles per large sample, not a frame-rate estimate.
