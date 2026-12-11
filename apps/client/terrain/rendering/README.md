# Terrain rendering

[Parent overview](../README.md)

Owns camera controls and native vegetation and standing-water render leases. Keeps visual material, physical contact and authoritative World state separate.

**Entry point:** [terrain-camera.ts](terrain-camera.ts). See the camera, tree-lease and water browser fixtures.

The free camera requests the same two-tile residency window as the orbit controls. Crossing the existing X thresholds updates demand. Leaving flight restores the previous orbit demand, including its choice inside the hysteresis band. The [surface inspector](inspection.ts) resolves a hit against a resident terrain tile, a closed water mesh, or one specific thin tree instance. A tree reports the distribution's checked feature key, its anchor in the viewport frame and the material of the picked prototype part. Retiring the mesh also retires its selection.
