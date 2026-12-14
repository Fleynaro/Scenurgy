# Runtime object interactions

Status: implementation branch. This plan records the target and gates, not features already shipped.

## Contract

A build recipe describes immutable construction and an initial pose. The built asset
may advertise versioned mechanisms by stable semantic part and occurrence IDs.
A live object instance owns its own mechanism state. A child is addressed by its
own occurrence path and mechanism ID under the owning World entity, not by a draw
index or a parent building's generic "open" value. Two placements of one reusable
door share a definition, never mutable state.

A parent may compose and expose child controls or declare an explicitly linked
mechanism (for example, one command for both leaves of a paired gate). It does not
reinterpret a component's controls. Static assets have no empty Interact section.
Dimensions, topology, seeds, style, and source-texture generation remain build
parameters. Different kinds of controls are schemas, not special cases in the UI.

Commands are capability checked, bounded, revision fenced and addressed to an
instance. Root, attachment and local part frames are distinct. A single evaluated
pose drives visual transforms, collision proxies, optical queries and navigation
clearance where those adapters are supported. Do not publish a physical claim
using only a visually moving mesh. Motion of an existing object must not call its
builder or mutate a retained recipe.

Save state and deterministic transitions, not one event per frame or a replay of
Havok. Idle or unloaded objects keep only sparse state; moving objects are sampled
against a trusted clock/tick and a reversible command reads the current fraction.
Bound per-instance and per-frame geometry and work. A destroyed or replaced part
cannot accept commands from the old binding.

## Delivery order

1. Shared descriptor validation and deterministic target/stop/reverse runtime.
2. Models interaction controls for two copies of a reusable door, plus the two
   linked main-hangar shutters of Venator. Verify no rebuild, unchanged stationary
   draws and a stable attachment under LOD changes. Explicitly fence incompatible
   Flight/Damage combinations until both use the same pose.
3. Authorized World commands, sparse state and cold replay; connect dynamic
   collision, navigation and vision as separate verified gates. Retain older
   published recipes unchanged.
4. Audit every registered Gallery builder. Track direct controls, compositions
   inheriting child controls, intentionally passive assets and unresolved cases.
   A catalog audit is not runtime feature coverage. Implement reusable families,
   then validate their actual asset coverage; keep the report current as new
   factories arrive. A new installed pack must not require a central class switch.

A pilot is complete only when two instances, stop/reverse, safe bounds, motion
at two LODs and an untouched stationary silhouette are shown through the actual
viewer. World support additionally requires mid-motion save/restore, stale and
unauthorized denials, and consistent moving-body, visibility and traversal probes.

## Current acceptance surfaces

Check these gates independently. A green Gallery test is not a passing World
test, and a clear aperture probe is not a route planner.

| Surface | Available behavior | Evidence or remaining boundary |
| --- | --- | --- |
| Models → Interact | Existing model varies its owned leaves/joints without a new worker build. Different copies and actuator phases stay independent. | [Browser tests](../tests/browser/gallery-interactions.spec.ts) and [catalog evidence](asset-interaction-coverage.json). |
| World → Levels with interactions | Commands target a pinned child occurrence; native moving contacts and renderer consume the same tick. Save/Continue resumes at the captured pose and admits subsequent commands in the continued lineage. | [Browser tests](../tests/browser/levels-interactions.spec.ts). Legacy static Levels is intentionally unchanged. Continued lineage has a bounded archive-depth limit, not unlimited compaction. |
| Passage clearance | On-demand local upright-capsule sweep through the chosen aperture against current native geometry; missing coverage never implies clearance. | Works only where validated native contact admission succeeded. No floor, full-route, multi-actor or future-tick claim. |
| Aperture visibility | Probe a selected nearby aperture from the current camera against the verified exact optical surfaces, using current committed mechanism state. | [Browser test](../tests/browser/levels-optics.spec.ts). Beyond admitted coverage the result is Unknown; this is not NPC sight or automatic visibility updates every frame. |
| Remaining rollout | Expand independent child controls and add verified adapters for other World providers. | [Audit](ASSET_INTERACTION_AUDIT.md) separates implemented Gallery motion from candidate controls, passive assets and unresolved designs. |

Run only the affected browser group after the local build, for example
`npm run test:browser -- tests/browser/levels-interactions.spec.ts tests/browser/levels-optics.spec.ts --workers=1`.
The corresponding local test files avoid building the browser bundle while
checking descriptor validation, real geometry, native contacts and replay.
