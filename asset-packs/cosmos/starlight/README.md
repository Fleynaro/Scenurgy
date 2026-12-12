# Starlight

[Cosmos](../README.md) · [Active star](star/README.md) · [Star sky](sky/README.md)

The public export `@scenurgy/cosmos-pack/starlight` contains `starlightGallery`. Both
cards accept a **complete** settings record. Merge director overrides into a selected
example before calling the builder; values from an earlier object never leak in.
The same bounds, steps and enum checks run for direct calls and editor examples.

```ts
import { starlightGallery } from "@scenurgy/cosmos-pack/starlight";

const star = starlightGallery.find((item) => item.id === "star");
const sun = star?.presets[0];
if (!star || !sun) throw Error("Star is unavailable");
const result = await star.build({ ...sun.values, seed: 42, spotCoverage: 0.06, lod: "mid" });
```

The local frame is right-handed, +Y north, +X prime meridian, longitude
increasing toward +Z. Optics are unlit linear RGBA with a white multiplier.
The stellar core instead uses an opaque sRGB surface map on white, with no second vertex tint.
All directions are derived from the seed and feature number without an RNG cursor.
These are worker-safe **gallery and composition** models, not a World physics
provider. They supply no collision, damage, attachment or gameplay capabilities.
Surface ranges describe rendered triangles, not guesses about occluded observations.

## Verification

From the repository root:

```sh
npx vitest run tests/unit/assets/cosmos-starlight.test.ts
npx eslint asset-packs/cosmos/starlight tests/unit/assets/cosmos-starlight.test.ts
```

The [focused suite](../../../tests/unit/assets/cosmos-starlight.test.ts) checks all
ten presets at all three LODs, range coverage, signed face orientation, normalized
normals, linear colour limits, exact maximum budgets, extreme arch curvature,
mass/radius/temperature separation, seeded reproducibility, binary angular
separation and absence of an opaque sky. Counts below include all draws.
Bytes are the positions, normals, colours, UVs, RGBA maps and index buffers only, not JavaScript
range records, temporary kernel arrays, driver overhead or GPU memory.

A local two-times supersampled CPU projection of actual output buffers was inspected:
solar front at all three levels and reverse, cool giant, blue star, active dwarf,
magnetic maximum, all three galactic sky levels and the binary field. This exposed
regular halo banding and too little solar contrast; the current wind field and
exposure shoulder reduce both. Far detail is intentionally coarse at the same
close camera. This is not a Babylon, Semantic Vision or real-device performance gate.
