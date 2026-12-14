# Live part controls in Models

[Asset Browser](../README.md) · [Rendering](../rendering/README.md) · [SDK data](../../../../packages/asset-sdk/mechanisms.ts) · [Runtime](../../../../packages/asset-runtime/mechanisms/README.md)

**Interact** appears only for an installed model that declares controls.
**Parameters** still describes the model to build, including initial openings.
A live **Target** (0–100%), endpoint buttons and **Stop** affect the selected occurrence, not its siblings or the generated recipe. **Initial** returns it to its authored pose. Try the **Independent bulkheads** preset in **Connected level**: choose the first gate, open it, then select the second and set a partial target. Both may move at once. The labels can be identical; the occurrence path and local control ID are the address.

If the provider declares named stops, **Destination** replaces the slider and endpoint buttons. Select a landing to travel to its exact fraction, even if it is not a whole percentage. **Stop** may hold between landings without turning that point into a new destination. **Initial** still returns to the authored landing.

Click an exact controlled surface to expose its quick action in **Inspect** and as a compact button in the 3D view. Both buttons use the same live control, not a separate UI state or a new build. A door's leaf or explicitly accompanying handle can operate that door. A rigid child may inherit additional actuators through its mounting hierarchy. The current target permits an immediate reversal during travel. Discrete controls use the next authored destination; switches show **Turn on/off**. To choose a different stop or set an exact fraction, open the full Interact panel.

Continuous lamps opt into `continuous: true` on a practical switch, or bind a [material dimmer](../../../../packages/asset-sdk/gallery-overlays.ts) to one or two existing stage IDs in `practicals`. The latter can restrict the illuminated surface to an exact lens finish while keeping a shared housing and reflector inert. Only stationary circuits may drive stage sources. Light and surface share the same 60 Hz fraction, including partial travel, reversal and reset. A named source can be a point or a cone (`beam.direction` in model axes, full `beam.angle` in radians); the contextual stage admits at most two in total. Neutral inspection removes stage lights, not the powered material. A live slider is not photometric or vehicle simulation.

## Ownership and work

- The [worker](../gallery.worker.ts) checks the provider output before transfer. [Partitioning](partition.ts) validates the manifest against exact semantic owners and requires indexed ranges to cover their draw once. It splits only mixed transform domains, remaps vertices at seams and keeps the same surface slots and image pixels. Identical ordered operations **in the same controller** can share a material draw; a second occurrence must remain independent. Both ordinary and damage preparation use the same partition. The resulting model still fits the existing 4,096-draw and 64 MiB admission caps or the build fails. Background and skinned geometry are not rigid actuators.
- The [instance adapter](player.ts) has no model names or provider imports. It drives only active controls in the retained Babylon paint loop, advancing the shared portable reducer at 60 fixed ticks per visible second. It applies absolute deltas from the generated pose to existing draws, including affine pre-transforms with the nonuniform normal shader. No per-frame geometry, index or texture upload, worker build or separate animation loop is needed. Once parked, a control stops scheduling paints. Hidden-tab time is discarded. Replacing the model or leaving the viewer disposes the adapter and stale callbacks cannot move a newer instance.
- The [panel](Panel.tsx) follows the same instance through lighting, contextual/neutral presentation and [flight](../range/README.md). The damage-worker snapshot is built from the initial pose: return all controls to that pose before enabling damage. Once a damage copy is loaded, controls stay unavailable even after disarming. Reset damage while disarmed, or exit the temporary flight, to restore interaction. Opening the panel never discards damage.
- Only a direct edit to the resident model’s `lod` field can hand off active or stopped moves. The [projection check](continuity.ts) requires the same occurrence, parameters, outfit, initial fraction, travel duration, stops and ordered motion of every shared owner. A lower detail may omit owners only as a strict subset of the higher detail, and only when their triangles actually disappear. For example, a tray continues tipping when its bolts are culled; returning to Near restores those bolts at the tray’s current pose. A stationary bolt, changed pivot, absent actuator or substituted sibling invalidates the handoff. Changing another value, loading a different asset, regenerating the same recipe or leaving Models starts a fresh preview. Saved settings contain the build recipe only. This is a local inspection session, **not** World event persistence, navigation, collision certification or a Semantic Vision update.

### Non-visual bearings

A [motion parent](../../../../packages/asset-sdk/gallery-overlays.ts) marked
`frame: true` is an actuator output with no triangle of its own. Use it for a
kinematic bearing that still moves real children when its fine geometry is
culled. It must not collide with a visible owner. Every reference to it must
be explicit; absent, cyclic or scaled chains are rejected. A frame consumes no
draw and cannot be picked, lit or damaged. Material ranges may stay together
only with matching controller, local transform chain **and** parent. The
[overlay tests](../../../../tests/unit/gallery-live-overlays.test.ts) exercise
two such chains in a single paint batch.

## Reproduce

Run `npx vitest run tests/unit/gallery-interactions.test.ts tests/integration/assets/gallery-lod-gestures.test.ts` for [mixed-material boundaries, independent instances, affine transforms, replacement and disposal](../../../../tests/unit/gallery-interactions.test.ts). Run `npm run test:browser -- gallery-interactions.spec.ts --project chromium-reference` for [the native Models route](../../../../tests/browser/gallery-interactions.spec.ts). It observes worker build requests and compares real canvas output as the controls change. [Exact part picking and the two quick-action locations](../../../../tests/browser/gallery-semantic-parts.spec.ts) have a separate native Models regression. These are functional checks, not a mobile GPU performance gate.
