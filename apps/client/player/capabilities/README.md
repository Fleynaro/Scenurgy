# Player capability bindings

[Player](../README.md) · [semantic and geometric ownership](../../README.md#which-layer-owns-what)

The [public player contract](../../../../packages/player-sdk/README.md) separates form fields, raw admission, committed World state and the lifetime of its projection. The static [installation registry](registry.ts) resolves a saved root by its independently installed exact catalog. Cold discovery reads installed catalog metadata only, before loading the selected execution or rendering adapter. It does not load code named in a request, infer an installation from a seed, or route on a story, preset or individual layout.

A pack with its own host and projection can add one or more `asset-packs/<pack>/player/<name>.player.ts` modules and rebuild the player. Export a named `registration` satisfying `PlayerRegistration` from `@scenurgy/player-sdk`. Its stable capability ID and order place the form in the menu, and its field metadata describes the same form to the Director. The current capability supplies the host's independently resolved genesis and admission grant. An optional `retained` loader supplies prior editions for exact-lock recovery. Duplicate current IDs fail installation, and an absent or shared catalog lock refuses recovery. Keep expensive host and viewport code behind method-local imports. Headless pack entry points do not load the player registrations.

The [rigid fixture editor](rigid-fixture/README.md) shares admission, motion, recovery and inspection between independently registered packs.

The [world prompt adapter](../prompt-world.ts) exposes installed form fields, defaults and choice IDs on explicit review. A capability can add a short hint about its scope and units. A compound control supplies its own prompt grammar, encoder and review summary, as in the [site sketch](../site-editor/prompt.ts). A missing codec fails before the model call. Both generated fields and hand edits reach the same capability author and admission path.

- [World composer](site.player.ts) uses the [site editor](../site-editor/README.md) and host-owned catalog for basic and advanced requests. For fresh requests the [installed registry](../../../../packages/generation/execution/installed-layouts.ts) dispatches the original reviewed wire to the [Site recipient](../../../../asset-packs/settlement/specialists/site/recipient.ts) for the journal's exact lock. Initial Standard planning and recovery borrow [bounded common preparation](../../compute/site/README.md#standard-initial-preparation). Standard spectator flight borrows a separate [signed continuation scope](../../compute/site/README.md#standard-spectator-continuation), while walking and other editions retain their existing transport. A required course still needs its own measurement reader. Recovery opens no writer: it verifies the retained plan and transfers bounded geometry for inspection. [Camera and walking controls](../site-navigation.ts) expose first-person traversal after native contact readiness.
- [Graded road survey](site.player.ts) opts into the exact grade v2 catalog using the existing Site sketch. Only the live creator offers two separate amendments: a verified terminal and then a verified upward grade. **Continue** opens the exact retained original, approach or full grade in the common viewport without a writer. It does not add a streamed walk or a native actor. **Signed road survey** keeps its original lock and ordinary upper-crossing behavior.
- [Dresser with interactions](furniture/README.md) starts with a split chest of drawers. Its tool selector opens other certified furniture editors under their own exact World catalogs. Actuate a child independently, save a checkpoint and continue without rebuilding the rest of the piece for each change.
- [Fence with swinging gate](rigid-fixture/README.md#swing-a-gate) operates a hinged bay in either direction. The closed position is in the middle of its travel. Save and resume the physical angle of the same gate.
- [Chair with seating](seating/README.md) uses two articulated contact bodies. Take a seat, save mid-approach, stand and let the other participant claim the same physical support.
- [Levels](levels/README.md) creates and saves a connected architectural shell from room demand and directed passages. Its five portable drafts and fully custom edits share the same installed compiler. Cold inspection rechecks the original binding and uses a free camera.
- [Cosmos](cosmos/README.md) submits editable celestial arrangements to its installed World host. Body selection, atlas framing and orbit guides are presentation only; there is no terrain or grounded observer.
- [Streamed elevation](elevation.player.ts) uses the historical upland catalog and a bounded worker pool.
- [Subtractive ground](subtractive-ground.player.ts) describes a directed path and two length requirements. [The headless host](../../../../asset-packs/nature/specialists/portals/README.md) owns semantic verification, physical placement and publication; the [renderer](../../rendering/static-surfaces/README.md) receives only reconstructed geometry in the retained frame. For this closed generation prefix the host separately grants the complete surveyed local collision set to [grounded exploration](../grounded-view.ts). That controller revalidates support on creation or continued checkpoints.

The host allocates a fresh address for an admitted Director command when its launch ends without a view. The contract renews only the top-level address tokens and grants no prior approval to the new draft. The player owns this temporary copy and releases it when a view opens.

New layouts under the same vocabulary reuse the corresponding binding and public operations. Add a binding only for a different installed host/projection contract, not for a new director example.

[Floor arrangements](furnishing.player.ts) author a variable number of use relations plus optional per-role construction and facing choices. The [host](../../../../asset-packs/interior/specialists/furnishing/README.md) owns admission, planning and recovery. Reference stock, placement proposals and render buffers share one persistent compute worker. A confirmed visual installation grants picking and orbit controls. Native walkability is a separate demand.

The installed passage observer grants a visible appearance vocabulary to the [player sight adapter](../perception/README.md). Its cue is an observer-facing description of the visible finish; it does not reveal the material substance or World identity.

The floor session binds its measured worker ports to one verified [furnishing capability](../../../../asset-packs/interior/specialists/furnishing/generation.ts). The [installed registry](../../../../packages/generation/execution/installed-layouts.ts) dispatches both the original reviewed `World.Generate` wire and later `World.Query` requests by the receiving journal's exact lock. Other layout families need not load. This unifies dispatch, not the remaining specialist planning or the full P20 migration.

The furniture inspector uses a native pick to select an owner, then requests only its permitted direct relation. An explicit empty label requires a complete certificate and a final page. The newest click owns the readout. A background click cancels the prior selection and closing the view retires pending reads. The [browser exercise](../../../../tests/browser/furnishing.spec.ts) checks both initial and continued timelines.

The ground and interior projections expose a [free camera](../../rendering/flight/README.md) over its existing scene. Its inspector reads the actual hit triangle or thin instance and reports the hit point in viewport metres. The renderer supplies any verified part, owner, placement and material. Flight can borrow a walking camera while the walker and its saved pose stay put. Returning restores the previous camera and controls. Flight creates no World events or checkpoint data.

[Floor installation](floor-installation.ts) selects current bundled manifests and families that reach the exact stock interior interface directly or through other verified dependencies. A retained edition can support a current supplier but cannot become a root by itself. After discovery every exact dependency is still required before invoking the standard furnishing host. The same [pack registrations](../../assets/committed/installed-packs.ts) provide the worker operations. Adding a compatible floor supplier requires one trusted pack registration and a rebuilt installation. Stock-only and original chair-only locks remain distinct recipients for earlier saves and presets. A different installed extension set can have a different lock. The implementation does not search arbitrary historical combinations from a catalog digest. [Dependency discovery tests](../../../../tests/integration/generation/floor-dependency-discovery.test.ts) exercise current and family stock through real measured World publication and cold rebuild. An equal name and version with different dependency bytes grants no access.

The optional inspection sink in the [player contract](contract.ts) carries detached, verified data for the current attempt. [The report](../inspector/README.md) joins this data to the normalized request retained at review. Draft state, diagnostic text and renderer state are never used for publication. An unavailable trace leaves the verified World usable.

The player also asks the [pack registry](../../composition/installed-packs.ts) for [semantic extensions](../../../../packages/generation/planning/semantic-contributions.ts) in the active floor setting. Each participating policy is pinned independently. Asset-only providers need no new declarations. The built-in current and historical catalogs remain unchanged when no policies contribute. [Inspection](../../composition/rule-catalog.ts) follows the active catalog and excludes programs from other editions.

### Terraced passages

The optional [terrace form](terrace.player.ts) selects the [separately
installed circulation edition](../../../../asset-packs/settlement/specialists/circulation/README.md#two-independently-installed-recipients).
Street or upper access and the path's dimensions are public requirements,
not builder commands. The regular registry also accepts advanced Director
JSON without the form's roles. A [fresh session](../../../../tests/integration/player/terrace-recipient.test.ts)
links only that edition to the registry. Recovery issues no command. Both paths
remeasure every live binding and can only use this exact catalog.

The [projection](terrace-projection.ts) displays indexed, frame-local
surfaces with an optional [metric finish study](../../rendering/static-surfaces/README.md#display-only-finish-studies).
The player opts into this view for the measured slot ranges; the ordinary
projection still defaults to flat swatches. A study is not an installed
appearance, an optical profile or an extra physical layer.
Overview, stair, landing and underground angles come from actual placements
and disappear when their subjects are absent. A parcel describes measured
ground and has no fabricated mesh. The caller gets a partial owner/recipe
report rather than invented rule trace data.

Orbit and flight work independently. **Walk on ground** is offered only
after the [frame receiver](terrace-contacts.ts) and [native lease](../../physics/static-contacts/README.md#circulation-frame-space-receiver)
verify the bounded dry-bank contact set, spawn, clearances and any installed stair
flight. Walk into the hall, strafe left to the stairs and face up the flight.
The upper landing and the underground opening can be offset from each
other. A saved eye is checked again on the new lease, never trusted as
a teleport. If native physics is unavailable the survey stays visible
without a walk control. This bounded scope does not authorize movement
across the water or claim mobile timing or streaming support.

[Player tests](../../../../tests/integration/player/terrace-edition.test.ts)
compare individual contact and viewport hashes through a cold fork. The
[browser journey](../../../../tests/browser/player-terrace.spec.ts) uses the
normal menu and walking controls through the off-centre upper doorway,
then continues from inside the passage in a fresh page. A second launch
with the native backend unavailable must retain inspection only.

### Bound sheet residency

The [terrace receiver](terrace-detail.ts) can authenticate one stationary,
single-part, single-material cut against the actual indexed Babylon upload
and the committed render/contact envelope. The [visual lease](../sheet-residency.ts)
binds world, timeline, revision, epoch, owner, frame, part, slot, lattice,
recipe and source. No lease crosses a save or a fork. An unsupported
projection remains static. These are **two tessellations of one presentation**,
not extra SDK levels or another physical representation.

Only the old and proposed visual resources may coexist. Each costs at most
216 KiB in numeric streams, plus a separate bounded source of at most
216 KiB; these are not driver or total process memory figures. A disabled
staging mesh must pass upload, boundary and current-demand checks. One
synchronous handoff on the original mesh replaces the entire draw range.
Reusing Babylon's shorter submesh on expansion would omit the rear wall
even though all indices were in memory. No transitions touch a body, actor,
survey or material.

The [native exercise](../../../../tests/integration/physics/terrace-walking.test.ts)
runs all projected surfaces and real Havok contacts in the same scene,
including opposite landings and a level entrance. It compares object
identity, physical rays, Babylon triangle picks and grounded movement during
publication, retreat and cancellation. A sealed visual with open contacts
and a missing contact triangle with intact visuals fail independently.
These checks do not measure pixels, semantic vision or mobile performance.

The ordinary **Terraced passages** player now requests this presentation
[after the first frame](terrace-camera.ts). Orbit, flight and the grounded
camera all use distance to the closest point of the measured cut envelope.
At four cells or closer the player requests the original sheet; at seven
cells or farther it requests compact patches. Between those edges it
holds the previous resident. No toggle, physics activation or new World
command is involved. A late request from another camera cannot publish.
Missing optional stock leaves the visible source usable.

The World status element distinguishes the full accepted `data-triangles`
from the post-render `data-resident-triangles` and `data-terrace-detail`
(`static`, `cells`, `patches`). These are counts for the entire submitted
surface set, not a count of fragments in view or graphics-driver bytes.
`data-contact-revision` is a separate, transient, page-local counter of
successful native controller activations. It is removed on retirement and
is neither a grant nor meaningful across pages.

Two [delivery controls](../../../../tests/browser/player-terrace.spec.ts)
block or hold the optional module at the network boundary. They leave the
World, surface data and native implementation untouched. The original
surface must remain walkable in both cases. In the delayed case the real
response arrives **after close**. No retired diagnostics may reappear,
and the same page must admit a different layout on a new activation.
