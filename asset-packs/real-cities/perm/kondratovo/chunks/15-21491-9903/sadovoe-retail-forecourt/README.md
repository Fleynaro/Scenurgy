# West retail access to the Sadovoe forecourt

The western 1.30 m of source apron lane `6603839` was clipped by the old
detail rectangle while the public open forecourt continues across it.
The added visible 4.2 m strip uses the unaltered two surveyed centerline
points. It stops where photographs show the open forecourt, not in the
unresolved north continuation of `14907315`. Existing lane and crossing
records, route graph and painted markings remain untouched.

Street views from 2025 show transitions between compacted ground, patched
asphalt and a distinct short exterior curb. Keep the 2023 shot as context
for hardstanding, not as the dominant surface treatment. Mask every existing
walk, road, curb loop surface, footprint, and the published complementary
Suvorova and Sadovoe geometry. The six edge limits and asphalt repairs are
photo fits, not survey station elevations. Do not invent parking stalls,
cars or a service route to the back of the shop.

`drawSadovoeRetailForecourt(s,id)` is additive in detail for existing
game cells `x4-z-4/x4-z-5`. It must not be used by overview or raw archive
mode. Shop approaches and gray kiosk are from the preceding package.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-retail-forecourt/compile.py --check
    npx.cmd vitest run tests/integration/real-cities-sadovoe-retail-forecourt.test.ts
