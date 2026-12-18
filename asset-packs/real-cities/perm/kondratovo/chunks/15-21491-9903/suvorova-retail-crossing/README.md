# Suvorova public crossing opposite Sadovoe shops

The measured axis `9097171` is unchanged. The two public 15 September 2025
directions show a yellow/white crossing, small preceding white dashes and
signposts paired with the raised-feature boards. Colored bands represent
the observed cadence; occluded wear is approximate. No obstacle height,
speed limits, signal operation, new crossings or actor behavior are inferred.

An existing visual fit accidentally inherited an 11.482 m paved transverse
profile from a different crossing. Here it overlapped 108 m² of the real
eastern sidewalk `18357094`. Replace only the authored asphalt faces of
that road span with a 7.56 m local visual profile and smooth end tapers,
preserving the actual source centerline and the real western drive
`11852634`. The two upstream painters remain intact outside their affected
cells. The low curb, actual landscaped shoulder and visible paved sidewalk
remain distinct from vehicle travel. The sidewalk ends at the published
southern paver-start reference; the previously described southern trail
has no emitted surface in that release and is not claimed to be connected.

Replace the two adjacent `drawSuvorovaFrontage` and
`drawSuvorovaFieldJunction` calls in `district-expansion.ts` with
`drawSuvorovaFrontagesWithCrossing(s,id,overview)`. The original painters
still run inside that wrapper, including in overview. Crosswalk paint is
scoped to the actual narrowed road polygon. The unfitted raw archive stays
unchanged. No panorama files, copied sign images or private map data.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-retail-crossing/compile.py --check
    npx.cmd vitest run tests/integration/real-cities-suvorova-retail-crossing.test.ts
