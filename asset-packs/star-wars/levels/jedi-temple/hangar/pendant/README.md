# Jedi Temple Hangar · downlight

## HD inspection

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
