# Upland terrain view

[Parent overview](../README.md)

Owns the scoped client terrain region and coordinates generation, render leases and native contact snapshots. Player traversal and resources are bounded to the current verified region.

**Entry point:** [terrain-view.ts](terrain-view.ts). Run the terrain browser scenario for native scene, streaming window and camera checks.

The [atmosphere](../rendering/atmosphere/README.md) samples the displayed origin of the moving window, not a requested destination or a DOM attribute. Clouds therefore stay in signed world space through handoffs. Near objects remain clear in a high flight: only the distant ring fades into the sky, unless the weather already limits sight more strongly.

Submodules: [generation](generation/README.md), [rendering](rendering/README.md), [physics](physics/README.md).
