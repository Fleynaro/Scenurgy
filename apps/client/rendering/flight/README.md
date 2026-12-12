# Fly-through camera and selection

[Browser rendering](../README.md) · [Player view contracts](../../player/capabilities/README.md) · [GUI plan](../../../../docs/GUI_PLAN.md)

[createFlightView](index.ts) lends a free camera to an already displayed Babylon scene. A projection supplies its existing canvas, positive measured scene extent in metres, a predicate for resident visual meshes, and a function mapping the nearest native hit to an inspector value. Constructing the capability allocates no camera or mesh. `enter` starts at the previous camera's world position and gaze, including from a grounded camera or orthographic review. Flight uses perspective. `exit` reactivates the original camera with its original input configuration. `dispose` releases the capability, and scene disposal closes an outstanding session. Each session controls only its own entry.

The [input adapter](input.ts) listens on the focused canvas. W and S move along the gaze, A and D strafe across the screen, E or Space ascends, Q or C descends, and either Shift boosts speed fourfold. The base speed covers 35% of the supplied extent per second. A frame consumes at most 50 ms of motion. `hold` gives the touch pad the same actions. Drag with a primary mouse button or one finger to look. Releasing within five CSS pixels selects. Crossing this threshold suppresses selection even if the pointer returns to its starting point. Losing focus, hiding the page or retiring the session clears held inputs. `reset` recovers the entry pose. `position` reads the current eye for a HUD without starting another render loop.

The renderer supplies ownership from its own validated bindings. For example, a batched mesh can return `{ value: detail, range: { firstIndex, indexCount } }`. The [highlight](selection.ts) shares its uploaded geometry and draws just this index interval with an independent translucent material. A picked thin instance uses its native instance transform. For a logical object spanning meshes the projection may instead supply measured world-space `bounds` around its complete extent. A background click, explicit dismissal, source disposal or exit releases the highlight and selection. A capped or scaled drawing buffer maps back to pointer CSS coordinates using the actual canvas rectangle and engine dimensions.

The projection owns render scheduling, streaming and any existing walking input. It can read `active` to continue painting an otherwise idle scene and pause its regular movement while the camera is borrowed. Flight inspects the geometry currently presented, has no collision controller, and sends no World commands. Rendering a newly resident tile or replacing a level of detail can invalidate its previous selection. A renderer may call `clearSelection()` as soon as it retires a binding. Terminal viewport disposal revokes the camera without reattaching old controls. The optional host-parented observer records entry, each completed selection gesture and exit with bounded outcome labels. Movement and idle frames do not generate diagnostic events.

Run `npm exec vitest run tests/unit/flight-view.test.ts`. The [regression cases](../../../../tests/unit/flight-view.test.ts) exercise both handedness conventions, tilted headings, bounded movement, orbit/input restoration, cancellation, native ray hits on a scaled canvas, triangle ranges, thin instances and cleanup. These CPU tests use Babylon's NullEngine to check transforms and lifecycle. The [browser scenarios](../../../../tests/browser/free-flight.spec.ts) exercise the rendered player viewport, fullscreen fallback, inspection, walking handoff and touch controls.

A projection may opt into a **directional range**. Only those views offer
**G / Extend terrain**. The optional `FlightRange` receives logical eye and
pre-clamp horizontal motion; a strafe or reverse therefore requests different
surroundings than a forward move. The provider first reports the independently
clipped X/Z limits in logical metres. The camera stops the **whole pitched
step** at the first crossed limit, so held forward or diagonal travel cannot
sink or slide while a worker is outstanding. Explicit lift still works, even
below ground. Motion outside the limit is discarded, not buffered. The provider
predicts demand from that admitted point and supplies a moving origin. Babylon sees small relative coordinates; the HUD and saved
viewpoint retain signed logical metres. No renderer must infer generation
authority from the key. Reset discards the range bookmark, leaving flight or
pressing G again closes the range, and every exit returns the previous camera.
