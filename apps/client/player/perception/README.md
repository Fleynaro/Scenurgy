# On-demand player sight

[Player entry](../README.md) · [Shared observation projection](../../perception/README.md) · [Native worker lease](../../perception/worker/README.md)

A host opens a verified visual surface and native contact independently.
The [grounded view](../grounded-view.ts) takes the observed origin from the
accepted capsule centre plus 0.62 m, not a camera after target rounding.
Reusing an installed index never licenses a sample from an old viewpoint.

[The control](control.ts) is available inside a grounded observer's walking controls. **Look around** takes the current eye centre/orientation and requests nine angular samples once. Accepted movement, camera turn, exit from first person or cancel clears the previous readout and revokes pending delivery. The button returns keyboard focus to the canvas so a player can keep moving. Sight itself cannot move the player, commit knowledge or update the checkpoint.

[The sensor](sensor.ts) borrows the shared browser compute queue and installs its optical index only on explicit demand. It uses an independent host-certified scope and full reference geometry, never the native body owner or a Babylon pick. The 90° by 60° synthetic observer samples to 16 m. It names an approved appearance only after two rays in a sector see the same owner's slot with at least 0.2 incident transmission. A visible unfamiliar face is described generically. A missing cell remains uncertain. Raw entity/slot identifiers, hidden state and silhouettes of unseen objects never enter the control's data type. This synthetic eye does not simulate illumination, adaptation, attention or memory.

Sight cancellations are local to the observer. Closing it immediately revokes readings
but retains its transport loan for the exact registered token's cleanup receipt. Adjacent jobs in the shared pool neither lose their budget nor get cancelled.
Admission refusal or worker/index retirement returns unavailable evidence.
The worker holds one bounded optical index, not independent permanent indexes
for arbitrary observers.

[Independent plane cases](../../../../tests/integration/perception/surface-observation.test.ts)
check threshold crossings, unfamiliar surfaces, stale eye and viewing direction.
