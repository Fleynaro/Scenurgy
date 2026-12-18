# Kondratovo gameplay cell projection

This directory contains no photographs or provider access data. It is a deterministic offline
view over the already-authorized and clipped four different map inventory pages. They are
authoritative and unchanged. The playback grid is **96 m ENU**, independent of map tile
projection or photo stations. The cell ID is xI-zJ in game-local metres; files use original
east/north integer centimetres, and the Models boundary flips north into Babylon's native south.

- manifest.json is the small directory: each ID, conservative world-space ENU box, and owners.
  The box includes actual attached footprints and draw widths outside the nominal square.
- cells/ID.json contains source tiles as provenance containers and the unique whole-homes list.
  Ownership is computed by the center of the combined original footprint bounds, not by slicing
  a building at a game boundary. Original part heights and absent heights are preserved.
- overview.json is a real map at low detail using simplified source footprints, roads and greens.
  Tiny volumes and local features intentionally remain in detail cells only.
- line cuts share literal rounded seam endpoints; an exact-boundary turn gets one outside join
  triangle, not two overlapping strips. Polygon cuts preserve holes and roofs are constrained.
- receipt.json records source digests, counts and rounding drift; any update to the original
  inventory must be followed by regenerating and checking these files.

On Windows from the repo root after installing Python + Shapely >=2.1 locally:

    python asset-packs/real-cities/perm/kondratovo/stream-data/capture-cells.py
    python asset-packs/real-cities/perm/kondratovo/stream-data/capture-cells.py --check
    npx.cmd vitest run tests/unit/real-city-stream-grid.test.ts

This is only data and checks. Chromium/Models loading, eviction, LOD, native object fidelity, and
pixel-level comparison are tested independently at the playback boundary.
