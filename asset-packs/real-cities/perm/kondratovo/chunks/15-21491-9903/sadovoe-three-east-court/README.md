# No. 3 eastern courtyard — lower Sadovoe
Four witnessed outside approaches (`5921321/14225637/18383452/5921323`) reach
unchanged mapped threshold anchors `2245070/2245071/2245072/2245073`, from
eight publicly archived 2023 viewpoints. The three eastern white concrete
porches are new geometry; the fourth (west-facing along this approach
sequence) stays with the surveyed residential builder. Surface fit and
foliage are approximate photo placement, not current-day topography.

The east edge clipping at E440.23 in the runtime archive removed about
30 m of driveway `14816743` before it could rejoin the exact shared node of
`18978027`. Draw only the missing asphalt from unchanged source lines
on the east rim: overlap and seam gap are zero. This does not open or
modify a route in the source graph. The rest of the drive, crossing,
parking and neighbouring houses are not modified.

The four entrance aprons touch both the carried road and the real
threshold landings without crossing original roadway or enclosed house.
The 2023 curb chain has openings, not a fictional continuous sidewalk.
Archived green IDs 2073291/3873334/3689458 under the observed shrub masses retain their exact borders beyond the original visual cutoff. One green bench is present only
where shown by station 1408453736. No new parking bays, hidden passages,
actors, provider imagery or photograph-based materials are included.

For detailed static plus streamed `x4-z-5`, run
`sadovoeThreeEastCourtTiles` on painter-only archive input and
`drawSadovoeThreeEastCourt` on the same Survey (not archive height).
The source graph and building owner should remain untouched.

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-three-east-court/compile.py --check
    npx.cmd vitest run tests/integration/real-cities-sadovoe-three-east-court.test.ts
