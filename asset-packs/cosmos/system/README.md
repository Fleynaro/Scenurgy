# Space system

[Cosmos pack](../README.md) · [Asset packs](../../README.md) · [Focused tests](../../../tests/unit/assets/cosmos-system.test.ts)

Select **Space system** and edit **Space layout · JSON**. Each example contains the complete placement data, not a scenario name, executable code or an external URL. **Solar System**, **Binary dawn**, **Exoplanet moons**, **Rubble stream**, **Galactic encounter** and **Stellar nursery** all follow the same dependency, placement, build and verification path. The composer returns a terrain-free Gallery model. It neither publishes World state nor allocates a terrain chunk.

## An editable layout

~~~json
{
  "metresPerUnit": 10000,
  "originM": [149597870700, 0, 0],
  "seed": 77,
  "sky": { "preset": 2 },
  "bodies": [
    {
      "id": "rock",
      "builder": "small-body",
      "radiusM": 5000,
      "atM": [149597870700, 0, 0],
      "rotationDeg": [18, 20, 63]
    },
    {
      "id": "chip",
      "builder": "small-body",
      "radiusM": 800,
      "parent": "rock",
      "orbit": { "semiMajorAxisM": 20000, "meanAnomalyDeg": 30, "eccentricity": 0.11, "centralMassKg": 1.6e15 },
      "values": { "seed": 55 },
      "detailWeight": 10
    }
  ]
}
~~~

In a worker, pass the same layout to the programmatic API. Supply only the eligible providers. Do not inject the composer into itself.

~~~ts
import gallery from "@scenurgy/cosmos-pack/gallery";
import { composeSpaceSystem, decodeSpaceLayout } from "@scenurgy/cosmos-pack/system";

const sources = gallery.filter(b => b.id !== "space-system");
const { model, placements } = await composeSpaceSystem(sources, {
  ...decodeSpaceLayout(text),
  lod: "near", projection: "physical", showOrbits: true, starfield: true,
});
~~~

## Admission and coordinates

- **bodies**: 1–64 per local view. Give each a unique, stable, case-sensitive **id** (1–48 ASCII letters, digits, underscores or hyphens, letter first; **backdrop** is reserved). **builder** selects an injected provider, e.g. **planet**, **small-body**, **star**, **galaxy** or **nebula**. One **star-sky** is separate, camera-relative and excluded from body bounds and picks.
- **preset**: zero-based child preset, default 0. **values** patches individual fields. The merged recipe must be complete and satisfy every declared type, step and range. **seed** (0–4294967295) at layout level addresses each seed by ID; a child seed wins. Without a layout seed, child preset seeds survive. Array order never selects a style or detail tier.
- **atM** is an XYZ tuple in metres, right-handed Y up. **parent** may reference a later object; it translates the local origin without inheriting axial spin or scale. Missing parents and cycles fail. **rotationDeg** applies X, then Y, then Z to the geometry and normals. Angle limits are ±360000°.
- Instead of **atM**, specify **orbit**. Required: **semiMajorAxisM** (1–10¹⁸ m) and **meanAnomalyDeg**. Optional: **eccentricity** (0–0.999999), **inclinationDeg**, **ascendingNodeDeg**, **periapsisDeg** (argument of periapsis), all zero by default. **centralMassKg** defaults to one solar mass and accepts 10¹⁰–10⁴² kg. A two-body Kepler snapshot maps (x, y, z) to (x, z, −y); supplied phase, not mass, fixes the instantaneous position. **showOrbits** adds nonphysical guide strips only for these ellipses. No time propagation, interaction forces or orbit-stability claim.
- **radiusM** is the authoritative SI scale (10⁻⁹–10³⁰ m, subject to any narrower child radiusM domain); the generated reference surface is scaled by the child's **facts.primaryRadius**, or its measured outer envelope if absent. Separate appearance controls in other units, e.g. radiusSolar, belong to the child. Rings, coronae and halos need not end at the reference radius.
- **minimumGapM** optional (0–10³⁰ m): compare SI positions against nominal spheres first, then conservatively include every mesh vertex in the radial envelopes. This can reject nonintersecting tilted rings or optically diffuse halos. It tests a snapshot, not future trajectories, screen-space overlap or rigid-body contact. Omit to layer overlapping gas and stars.
- **sky** takes a preset and values. Programmatic **starfield** defaults to whether sky was supplied; set false to hide the shell. **showOrbits** defaults off. These switches, **lod** and **projection** are outside the JSON layout in the Gallery.

## Physical positions versus overview

**physical** (programmatic default): subtract **originM** in double precision before adding local offsets. Divide positions and radii by **metresPerUnit** (10⁻⁹–10³⁰). Absolute positions and origin components are bounded by ±10³⁰ m on input. Use returned **relativeM** and **offsetM** to retain fine local detail even when a galactic **centerM** cannot represent it. Body size may be subpixel at true scale. A display radius outside 10⁻²⁵–10²⁵ or a centre farther than 2²² radii fails rather than silently collapsing float geometry: split into local views or use the atlas.

**atlas** is intentionally not to scale. An offset of length d keeps its direction but maps to (d / metresPerUnit)^distancePower around its parent. Display radius = referenceSize × (radiusM / referenceRadiusM)^sizePower. The optional **atlas** block sets all four: distancePower 0.05–1, sizePower 0–1, referenceRadiusM 10⁻⁹–10³⁰, referenceSize 10⁻⁹–10⁹. Without the block, powers default to 0.5, referenceRadiusM to metresPerUnit and referenceSize to 1. Neither mode alters the SI placement results.

Solar radii are rounded [JPL mean radii](https://ssd.jpl.nasa.gov/planets/phys_par.html), not equatorial radii. The eight nominal orbits use rounded [JPL elements](https://ssd.jpl.nasa.gov/planets/approx_pos.html) with Earth approximating the Earth–Moon barycentre. Compare [NASA's distance and diameter table](https://nssdc.gsfc.nasa.gov/planetary/factsheet/). Phases are composed for legibility, **not** an ephemeris for a particular date. Other systems are fictional, including the illustrative binary companion and nursery.

## Cost, semantics and limits

**lod** is a shared ceiling, default **mid**. Near assigns one full-detail view and up to eight medium companions; medium assigns up to four medium views. Others are far. Ranking uses display radius × **detailWeight** (0–1000, default 1) with stable ID ties. Explicit **values.lod** reserves a slot or rejects the request; the backdrop never needs more than medium. Select one body at near for unrestricted individual inspection. Guides use 192/96/48 segments. No provider is built and discarded to guess its cost.

Layout limit: 32768 UTF-8 bytes, depth 8, 4096 nodes and 256 fields per object. The composer validates all deferred dependencies before building any. It then builds sequentially on the calling worker and checks aggregate limits before allocating transformed buffers: 350000 triangles, 64 MiB typed streams including colours, 4096 draws and 262144 surface ranges. A failed child rejects the result, without partial publication. The budget is for output, not peak worker memory. A local view is not a streaming simulation.

Meshes, material parameters, per-face ranges and vertex colours come from the installed children. Mesh parts, range owners and material slots carry the stable body prefix. This does not create colliders, damage behavior, light transport between bodies, or gameplay visibility evidence. The automated suite checks CPU geometry, identities, tiers, astronomical rebasing, custom provider injection, malformed input and actual installed recipes. It does not establish visual approval or mobile performance.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Space system · Solar System**

![Space system, Solar System, rendered in the asset inspector](../previews/hd/space-system.jpg)
