# Karl-Marx 4: verified north pedestrian frontage

Four saved public-road stations from 15 September 2025 show a continuous
raised asphalt footway, concrete curb, six raised residential porches,
narrow lawns, an autumn tree, local bushes and the flowerbed. The source
vector inventory still has its original road 6492848 and original building
105887111. It contains no footway in this photographed strip. No cars,
people, source imagery, new doorway positions or utility infrastructure
are inferred into the scene.

The real archival entrance anchors are preserved, and only the visibly
matched north-facing exterior geometry is fitted. The threshold and the
measured step surfaces use the same face frame in the apartment builder.
Colors, stair counts where partially obscured, offsets, curb heights
and planting are reasonable visual approximations, not a civil survey.
The remaining building entrances and the old passage are unmodified.

A single locally reproduced 144.421 m² of asphalt includes the 96.46 m
footway, with only short verified paths to the stair feet where needed.
The existing archive road surface reaches it at its original .025 m;
the vertical curb and sidewalk provide the difference in height.
The full street and actual streamed game cells x0-z-1 and x1-z-1 use the
same clipped triangles: they meet along E96 without double surfaces.
The porch treads belong to the address builder, not a second street
renderer. The low flowerbed uses only newly recreated simulated plants.
This is exterior scene geometry, not a navigation or accessibility claim.

Reconstruct offsets from the immutable local authoritative road/house file:

    python -B asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/residential-four-north/compile-frontage.py --check
    npx.cmd vitest run tests/unit/real-city-four-north-walk.test.ts tests/unit/real-city-residential-survey.test.ts
