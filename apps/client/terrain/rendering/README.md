# Terrain rendering

[Parent overview](../README.md)

Owns camera controls and native vegetation and standing-water render leases. Keeps visual material, physical contact and authoritative World state separate.

**Entry point:** [terrain-camera.ts](terrain-camera.ts). See the camera, tree-lease and water browser fixtures.

The free camera requests the same two-tile residency window as the orbit controls. Crossing the existing X thresholds updates demand. Leaving flight restores the previous orbit demand, including its choice inside the hysteresis band. The [surface inspector](inspection.ts) resolves a hit against a resident terrain tile, a closed water mesh, or one specific thin tree instance. A tree reports the distribution's checked feature key, its anchor in the viewport frame and the material of the picked prototype part. Retiring the mesh also retires its selection.

**Extend terrain (G)** is a separate, opt-in spectator projection. It requires active free
flight and this terrain capability; modifier shortcuts do not trigger it. [Flight range](flight-range.ts)
holds the old two-tile view while a signed 5×5 neighbourhood loads through the existing
worker. [Display leases](landscape-lease.ts) upload disabled meshes; a complete transition
activates the new window at once and translates retained ground, water and trees relative
to the same 64 m origin. The inspector translates hits back to logical metres. Direction
comes from actual horizontal travel, including strafing, not only gaze. The camera waits
inside resident bounds; the last committed view survives a failed or superseded demand.

During this spectator projection the old physical window is withdrawn, not advertised as
collision-ready terrain outside its grant. Exiting restores the ordinary orbit demand and
checks native contact anew. **Reset view** also discards the bookmark. Exiting flight and
then saving a checkpoint preserves the last displayed logical eye, gaze and window centre,
not transient worker jobs or rendered chunks. **Continue → Free flight → Extend terrain**
uses it only if its witness matches the restored landscape. This is not actor traversal,
a new journal event or a claim that settlement roads extend out of this terrain survey.
See the [browser replay](../../../../tests/browser/flight-expansion.spec.ts).
