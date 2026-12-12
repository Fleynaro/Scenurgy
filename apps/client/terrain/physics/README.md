# Terrain contact window

[Parent overview](../README.md)

Describes and installs a bounded native terrain collision snapshot and water/ground contact profile. Missing native data remains unknown instead of claiming clear traversal.

**Entry point:** [terrain-native-window.ts](terrain-native-window.ts). Terrain physics tests and the browser-view movement fixture check contact and disposal.

[Contact residency](terrain-contact-residency.ts) is the existing DetailResidency
service bound to the camera's fixed three-cell survey, not a second worker queue.
A cell's physical recipe includes World, timeline, writer epoch, revision,
catalog, frame, address and the fixed contact tessellation. Orbit and bounded
free camera both reuse the common centre body when crossing the fixed survey,
even when the visual LOD changes. The incoming pair is claimed before retiring
the old pair; old-only bodies are removed before a new provider can mount.
Independent holders can retain one exact cell without borrowing each other's
abort signal. A new World, origin or native backend never borrows old bodies.

The three possible cells account for at most 384 KiB of logical contact
reservations and one active provider, not a measurement of native heap size.
[Both-order tests](../../../../tests/integration/nature/terrain-contact-residency.test.ts)
compare actual transferred collider bytes and Havok hits across eviction and
re-entry. Only current independently tested bodies can mark static contact
ready; neither this nor a visual mesh certifies traversal.
