# Beach amenities

[Streetscape](../README.md) · [Native provider](index.ts) · [Placement](../../generation/terrain/beach.ts) · [HD review plan](../previews/hd/beach.json)

![Shaded seating, watch post, boards and a volleyball net](examples.jpg)

The elevated wooden lookout, seated pairs and sports bays are **separate activities**, not a single immutable beach scene. The [Lummus Park waterfront](https://www.miamibeachfl.gov/city-hall/parks-and-recreation/parks-facilities-directory/lummus-park/) informed the separation of the walking route, sports and shade. Local +Z faces the sea. The centred footprint grows along X with one clear aisle between adjacent bays.

- `shades` (0–4), `radius`, `clearance`, `pitch`, `pairs`, `striped`, `chairs` (0–2), `recline` and `table` arrange split canvas gores, chair frames and a small pole table.
- `watch`, `deck`, `overhang` and `flag` shape a glazed post with a raised platform, timber supports and access ladder.
- `boards` (0–6), `net`, `span` and `top` configure a braced rental stand or a net at a controlled height. `hire` adds a shaded timber service booth with a chalkboard. These are static assemblies, not game actors. With no bays selected the fixture becomes a single recliner.
- `gap` controls aisle width. The palette, stock wear and polish are independent. Numerical fields use metres except counts and fractions; [controls](index.ts) defines bounds and defaults. At distance the provider drops fine braces, mesh and seams but keeps the coloured canopy, tower silhouette and supports.

The [street survey tests](../../../tests/integration/assets/streetscape.test.ts) check native geometry and ownership across all three LODs. Recreate this preset sheet from the four frames with the [pack review tool](../previews/hd/README.md), substituting `beach.json` for `city.json`. See the [marine probes](../../../tests/integration/vector-terrain.test.ts) for automatic shoreline placement, not just individual assets.
