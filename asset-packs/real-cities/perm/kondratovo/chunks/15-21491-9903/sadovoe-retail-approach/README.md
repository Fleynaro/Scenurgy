# Public south approach of the Sadovoe shop row

Preserve the retail walls, original archive routing and the already repaired
east junction of Sadovoe. This separate approach uses five surviving original
walking axes: the three-branch public route `10046050 → 1386818 → 1676806`
toward the original crossing coordinate, and the T-connected storefront paths
`14594008/14594007`. Their metric centerlines are not moved or connected by
arbitrary new branches. New surface polygons complement existing geometry.
The rough approach is distinct from the paved footpath; the plain trade apron
does not invent markings or parking spaces.

The compact gray roadside enclosure `4164955899` is individually modeled
from the exact source footprint and retained 3 m height. Durable faceted
cladding and the outward upper hood are visible in 2023 and 2025 independently.
No entrance, tenant, sign, interior or hidden face function is invented.
The landscaping includes only the photo-readable broad foliage outside the
retail building. No source images, cars, occupants or transient props.

For static and streamed Detail, use `drawSadovoeRetailApproach(s,id)` in
the existing district-expansion pass. Game cell `x4-z-4` alone owns the
runtime geometry. This passage painter never masks the archive or replaces
the opposing crossing.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-approach/compile.py --check
    npx.cmd vitest run tests/integration/real-cities-sadovoe-retail-approach.test.ts
