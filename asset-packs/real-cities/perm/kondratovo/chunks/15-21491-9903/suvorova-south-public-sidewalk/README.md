# South Suvorova paved sidewalk

Six independently positioned archive panoramas on 15 September 2025 show
a paved sidewalk beside a solid white edge line, a distinct concrete curb
and a bush-covered margin. This is the observed 145.177 m continuation
of plan trace `18357094`, starting at the exact end of the earlier
Suvorova crossing installment. That older 50.85 m and zebra are not copied.
The field-junction draft had stored the path but emitted zero triangles:
its too-wide road entirely masked the real sidewalk. Carry the established
local 7.56 m road profile along the unchanged source centreline here,
preserving the genuine western gravel head `3642986`. There is no new
through-road route or widened opening.

Retain both game-cell owners. Existing geometry is subtracted before
compiling the sidewalk, and the branch and north sidewalk have zero seam
gaps. Curbs, solid white side paint and grounded vegetation are distinct
procedural geometry; canopy sizes/spacing are photo fits, not a plant
survey. No cars, people, provider photos, fenced interior or path beyond
the last verified station is included. Corrected asphalt is supplied to
the existing `drawSuvorovaFrontagesWithCrossing` wrapper; no global or
overview changes are needed.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-south-public-sidewalk/compile.py --check
    npx.cmd vitest run tests/integration/real-cities-suvorova-south-public-sidewalk.test.ts
