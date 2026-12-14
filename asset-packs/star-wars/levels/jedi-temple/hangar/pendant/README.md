# Jedi Temple Hangar · downlight

## Original HD inspection (before close-up tooling)

![Pendant housing and circular diffuser viewed from below](../../hd/jedi-temple-downlight.jpg)

**Jedi Temple · Hangar downlight** · LOD 0 · 1,696 triangles · 6 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Room](../README.md) · [Builder](index.ts) · [Fields](../controls.ts)

![Cool shaft and dry amber fitting, actual Babylon captures](presets.jpg)

Use `jedi-temple-downlight` or `buildTemplePendant(lod, edits)`. Its top mount is at the origin with +Y outward, body hanging along −Y. The swept waist, trim ring and lens share stations; emitted surfaces and dust scatter have different optical slots.

- `radius`, `drop`, `height`: housing radius, depth below mounting surface, and distance to finished floor in metres. `studs` distributes pilot lenses by equal angles.
- `spread` is radius gained per metre; `mist` sets apparent shaft opacity. Transparency fades quadratically to zero at the deck. At zero emission or scatter, and at far LOD, the cone is absent. No extra runtime light or collision object is allocated for it.
- `trim`, `wear`, `panels`, `ribTint` control polish, near aging, trim metal and housing enamel; `lamp`, `pilot`, `gain` control the two emitter pigments and gain. `lod` reduces bead and band detail. The main structural housing retains a fixed 48-sided section and a physically seated cap.

[Capture setup](../README.md#reproduce): default eye (4.5, −5.5, −9.2) → (0, −3.5, 0), FOV .83 rad; amber eye (4, −5.5, −7) → (0, −1.4, 0), FOV .67 rad.

## Inspection geometry

**Geometry** is independent from material resolution. Standard smooths only
the rolled flanks with analytical cone normals, keeps the lens lip sharp,
fits the pilot lamps clear of the neck and adds collar and lens returns.
High adds tapered cooling fins and retained pilot bezels. Ultra subdivides
the fin bank and adds a separate retaining band below it. No new emitters,
light passes or changes to the mounted room's collision recipe are required.

Cool shaft, inspection mesh triangles (before runtime partitioning):

| Geometry | Near | Mid | Far |
| --- | ---: | ---: | ---: |
| Eco | 1,696 | 1,040 | 544 |
| Standard | 2,400 | 1,040 | 544 |
| High | 3,888 | 1,392 | 544 |
| Ultra | 4,320 | 2,176 | 544 |

Ultra with ten pilot bulbs uses 7,392 triangles, eight coating batches
and 416,832 bytes for positions, normals and indices. These budgets count
the inspection mesh only, not runtime light cost or mobile FPS.
