# On-demand player sight

[Player entry](../README.md) · [Shared observation projection](../../perception/README.md) · [Native worker lease](../../perception/worker/README.md)

The [terrain passage host](../capabilities/subtractive-ground.player.ts) opens a verified visual surface and native contact independently. Only a live explicit request constructs its one-owner optical snapshot and appearance dictionary. The [grounded view](../grounded-view.ts) takes the synthetic origin from the accepted capsule centre plus 0.62 m, not from the camera after targeting. Babylon can shift its own Z coordinate by 1 mm for an X-aligned view. That rendering adjustment is not an actor movement. Reusing an installed index never licenses a sample from an old viewpoint.

[The control](control.ts) is available inside a grounded observer's walking controls. **Look around** takes the current eye centre/orientation and requests nine angular samples once. Accepted movement, camera turn, exit from first person or cancel clears the previous readout and revokes pending delivery. The button returns keyboard focus to the canvas so a player can keep moving. Sight itself cannot move the player, commit knowledge or update the checkpoint.

[The sensor](sensor.ts) borrows the shared browser compute queue and installs its optical index only on explicit demand. It uses an independent host-certified scope and full reference geometry, never the native body owner or a Babylon pick. The 90° by 60° synthetic observer samples to 16 m. It names an approved appearance only after two rays in a sector see the same owner's slot with at least 0.2 incident transmission. A visible unfamiliar face is described generically. A missing cell remains uncertain. Raw entity/slot identifiers, hidden state and silhouettes of unseen objects never enter the control's data type. This synthetic eye does not simulate illumination, adaptation, attention or memory.

Sight cancellations are local to the observer. Closing it immediately revokes readings
but retains its transport loan for the exact registered token's cleanup receipt. A sibling
terrain job is not canceled or uncharged. Admission refusal or worker/index replacement
returns unavailable evidence; a later explicit request can install again. The worker
still has one bounded optical index, not independent resident indexes for multiple observers.
The [held terrain/portal probe](../../../../tests/integration/perception/player-compute.test.ts)
checks real worker payloads, stale eye, shared admission pressure, retry and release.

[Player browser test](../../../../tests/browser/player-world.spec.ts) opens the actual accepted entrance, requests a reading, moves, and verifies that the obsolete text is retired. [Independent plane cases](../../../../tests/integration/perception/surface-observation.test.ts) check threshold crossings, hidden entities, unfamiliar surfaces, stale eye and viewing direction.

The [inspected control capture](sight-review.png) is from the production Chromium run on seed 41027 at the measured Z-directed entrance. The readout groups one observed finish across the three sampled sectors. The desktop image is functional evidence for this control, independent of the physical mobile release gate.
