# Measured circulation

[Settlement specialists](../README.md) · [Spatial planning](../../../../docs/SPATIAL_LAYOUT_PLAN.md) · [Generation control](../../../../packages/generation/README.md)

[Geometry](geometry.ts) exports the local survey and part contracts. The [survey](survey.ts) samples ground and provides a common datum. [Part providers](parts.ts) expose posed readbacks, measured envelopes and named connection ports. [The installed algorithms](stock.ts) own construction details. A declared port alone cannot prove that a pedestrian can use the assembled connection.

[Join checks](joins.ts) test compatible port pairs against their actual readbacks. [Storey traversal](storey-route.ts) measures an interior change of level. [Span traversal](span-route.ts) checks the dry approaches, support and wet interval on an exterior crossing. A rejected join discards that assignment. Only the coordinator can authorize another assignment and commit through World. These measurements own no journal or persistent renderer resources.

Run `npx vitest run tests/integration/settlement/construction-parts.test.ts` to exercise independent realizations, joined contact checks and failed support on different surveys. These geometry checks alone do not establish production eligibility for a catalog or compatibility with an arbitrary saved edition.

## Requested construction and later revisions

[The installation](catalog.ts) is available through the normal pack registry. Start with `circulationDraft(head)` and submit ordinary `World.Generate` data. For example, `provideUpperAccess()` derives an enclosure and an ascent. Independently adding `provideCrossing()` asks for a deck across measured water. To add an entrance in another command, declare an existing shelter under any local name, pin its `worldRef`, request a new run and direct `continues(run, shelter)`. The [rule source](../../semantics/rules/circulation.rules.ts) defines the stock activities and existential requirements. [Demand projection](demand.ts) intersects all hard volume constraints, exact three-coordinate datums, measured widths, lengths and water setbacks.

[Identity planning](identities.ts) allocates fresh IDs around earlier bindings and tombstones. [Inventory readback](inventory.ts) remeasures each live owned construction in the granted frame and follows its indexed birth batch. Plans keep its original pose, protected claims, neighboring solids and occupied ports. A repeated verified relation may finish with a receipt at the same revision. A mixed batch can add a new ascent, approach or shelter with only the necessary genesis, edges and initial asset bindings. A second claimant at an occupied opening fails. External asset bounds and reservations both obstruct new placements. Unknown physical evidence or an over-budget frame stops the entire attempt.

[Placement](placement.ts) connects independently selected port offsets, then searches reversible translations for each component. Mounts and joins declare their part reads to the common specialist search. The measured parts feed independent join checks and share each opening's remaining capacity. [F11 publication](world.ts) reconstructs the occupied frame and selected assignment at the exact publication revision. [Bindings](binding.ts) store local metre envelopes, frame-space pose, geometry digest and recipe version. The original single-publication recipe remains readable. `restoreCirculation` recreates all live geometry and current joins without a new search or a writer mutation.

This installation surveys one 64 m by 64 m terraced cell. The stock devices run in the positive X direction on level bearings. Anchors lie on a 125 mm representable lattice; the free grid-step search is coarser. A flight can occupy an independently chosen loft only when the actual landing, first flight, upper landing and opening agree. A deck needs the right width, measured water under the span and dry supported ends. A parcel and its enclosed house can share land. Independent solids must have disjoint footprints. Limits include 12 request roles, 64 live assets and claims in the granted frame, 32 joint provider trials and 4,096 placement attempts per delivery by default. Taking a new neighbour cannot move an existing foundation to make a request work.

Run `npx vitest run tests/integration/generation/circulation.test.ts tests/integration/settlement/construction-parts.test.ts` for the registered semantic path, physical counterexamples and occupied-world replay. The historical hall, crossing and river-house locks remain separately testable through their original pinned readers.

The [Chromium inspection](../../../../tests/browser/circulation-review.spec.ts) opens the public generation service, publishes three commands, cold-loads the world and uploads the actual frame-space triangles to the native renderer. Its reported ray hits distinguish the road, doorway floor, first riser, bridge and adjacent water. The four saved views cover the settlement, entrance, interior flight and crossing. This checks visible geometry and the ownership of visual hits at a held-out seed.

![Recovered overview, doorway, interior staircase and bridge at seed 86213](recovered-circulation.webp)

## Independent suppliers

A separate publisher can call [`prepareCirculationSupplier`](suppliers.ts) with its own namespace, semantic version, exact circulation policy pin and locally registered part algorithms. Pass the resulting pin, manifest bytes and links to `installCirculation(undefined, [supplier])` and register `circulationCapability(installation)` with the ordinary installed-layout registry. A supplier may declare a concrete output under a stock interface. Its own provider and design live in its namespace. Changes to version, dimensions, interfaces or nominal ports change its design artifact. Installation checks the bytes, dependency pin, matching registered executable outputs and immutable design profile before granting a command.

A provider can declare a planar port offset `{x, z}` in local millimetres when an
opening is laterally displaced from its survey datum. The existing scalar X-only form
still hashes to its original artifact. The layout propagates both coordinates through
the requested component and reconstructs them on historical replay; the measured
mouth and geometry, not the declaration, still decide physical acceptance.

The [independent road regression](../../../../tests/integration/generation/circulation-supplier.test.ts) registers two externally owned techniques. Both advertise the same new type and 7.75 m by 2 m dimensions. One leaves half its contact mesh missing; the common verifier rejects the visible strip. The other builds and joins two separately supported pieces, then reaches the door of a stock cottage at a 47.75 m datum. Its own package digest, segmented material and contact triangles survive a cold read. Removing its exact catalog, corrupting the bytes, altering the linked recipe version or omitting a declared implementation is covered by the same test.

### Supplying measured prerequisites

An independent provider may declare `reads` on its existing directed source
ports (`departure`, `mount`, or `foundation`). The circulation projection
resolves each one through the selected directed relation, not by a name, nearby
asset, or a second request. The common specialist graph measures the selected
destination first. The union of its actual render and contact triangle extrema in frame
millimetres reaches the consumer's `measure` callback; advertised bounds,
mesh buffers, and the World do not. A missing unique edge or unreadable target
does not become support. Contact and access still need their separate joint
checks. This is a read of a mesh envelope, not approval to mount on an
arbitrary surface or a signed claim of structural capacity.

The source-port declaration is part of the provider artifact. A changed
declaration does not alter stock editions without reads, and it cannot be
linked against a previous supplier pin. Independent World verification repeats
the measured assignment. Cold materialization binds the read to its durable
target in the consumer's original birth receipt, then remeasures one provider
per owner without rediscovering alternatives. No extra event or journal writer
is needed. A port can consume only an already linked, scoped target with two
bounded mesh streams. Unlinked operation families and cyclic dependencies do
not gain a fallback.

[Local regression](../../../../tests/integration/generation/circulation-measured-dependencies.test.ts)
uses two separately pinned suppliers, a fresh small venue and a previously
committed taller venue in a changed survey. One trial cannot replace a rejected
offer; the next authorized alternative succeeds without partially publishing
the first. A retired writer has to remeasure before a new attempt can publish.
Both exact editions and replayed streams are checked.

### A covered terminal passage

[`rockWalkProvider(namespace, riseMm)`](rock-walk.ts) is an **optional** independently
linked `circulation:Run`. Register it through `prepareCirculationSupplier` using its
own namespace and the original circulation policy pin; install the supplier with
`installCirculation(undefined, [supplier])`. Declaring its `CoveredRun` output and
an incoming `continues` edge requests a real opening. It has no departure through
its solid rear wall. Neither the stock manifest nor historical provider profiles
change when no such supplier is installed.

A level terraced substrate and complete water readback are mandatory. The licensed
solid is embedded 375 mm in that surveyed ground, with a finished path 125 mm
above grade plus the supplier's separately pinned rise (0–4 m at 0.5 m increments).
This creates a bounded hillside sector; it does not cut through an unrelated,
already committed tile. Requested walking dimensions are 3.5–8 m by 1.5–3 m in
0.5 m increments. A 2 m open approach leads inside a real subtractive Nature
volume with 2.5 m headroom and 1 m of overhead rock. The reservation includes
the full solid, shoulders, overrun and back wall, not only the path.

The host regenerates the profile from the survey, occupied extent and installed
design. Two mutually consistent output streams carrying a foreign source pin
are still rejected. The [registered cut tests](../../../../tests/integration/generation/circulation-cut.test.ts)
exercise one grant, an actual stock paving seam, different dimensions, exact cold
reconstruction, a capped boundary on each stream and unauthorized survey claims.

### A level change before the next run

[`upperWalkProvider(namespace, centreMm)`](upper-walk.ts) offers a shelter
with the west entrance, an open stairwell and an independently addressed
upper outlet. The offset is relative to the **building**, not the stair.
The release keeps this architecture and the subtractive technique outside
the default policy. To admit both to the same writer, install their portable
artifacts as separate suppliers, for example:

```ts
const base = await installedCirculation();
const hall = upperWalkProvider("builders", 2500);
const rock = rockWalkProvider("stonework", 3000);
const edition = await installCirculation(undefined, [
  await prepareCirculationSupplier("builders", "1.0.0", base.pin, [hall]),
  await prepareCirculationSupplier("stonework", "1.0.0", base.pin, [rock]),
]);
```

Use `edition.metadata.lock` for the journal and register
`circulationCapability(edition)`. A normal command can ask for `upperAccess`
on an abstract shelter, a `continues` connection from a pavement and a
`continues` connection to a `stonework:CoveredRun`. No declared flight or
role naming convention is needed. The entrance and ascent can instead
already exist. A chart label, successful provider selection, or two aligned
mouths alone do not prove this composite route.

[Transfer dependencies](transfers.ts) are keyed by durable occupied ports.
An active elevated departure needs a real flight in its own enclosure. The
planner can reject a missing dependency before any placement. The winning
placement, the independent publication check and recovery must all verify
the ground approach when present, the staircase and the complete intervening
upper floor. The new transverse and longitudinal sweeps start exactly at the
previously certified landing. Both include the entire turn square, re-read
all connected contributors and demand shell-owned support on both streams.
The outward joint uses the real displaced doorway and the destination's
independently measured arrival. `restoreCirculation` returns transient
`transfers` with poses and durable owners only for active transfers. They are
never journal shortcuts.

The [compound tests](../../../../tests/integration/generation/circulation-transfer.test.ts)
cover two different signed offsets and held-out seeds, cold stream digests,
replay receipts, a retained three-owner assembly extended at a later
revision, a competing claimant, missing stair, incorrect ledge elevation
and a foreign blocker through either upper leg on either stream. This is
static evidence for the finite terrace, not a general cave or stair solver.

### Two independently installed recipients

The [settlement manifest](../../manifest.ts) registers both the original
`installedCirculation()` and the optional [terrace edition](terraces.ts)
returned by `installedTerraceCirculation()`. They share the original policy
pin, not their complete catalog locks. Pass the chosen installation to
`circulationAuthority(head, kit)` for review and `restoreCirculation(journal,
signal, kit)` for recovery. The ordinary installation remains the default
reader. Neither the command nor an archive can attach suppliers.

`ridgeworks` supplies upper outlets at signed facade offsets of +1.75 m
and −4.50 m. `terraces` supplies both an elevated `CoveredRun` and a
street-grade `LevelRun`. A designer can specify a compatible type or pin an
exact design. Unrelated goals can still select any stock supply. A linked
provider is an alternative, not a declaration that any two ports fit.
The [installed-path tests](../../../../tests/integration/generation/terrace-deployment.test.ts)
exercise both offsets, a street-level joint without a stair, a stock-only
shelter, mismatched grants and exact recovery **without** test registration.
The [native journey](../../../../tests/integration/generation/circulation-rock-native.test.ts)
also tests independent alternate suppliers and sealed-rock counterexamples.
