# Raised beds, pots and verge planting

[Streetscape](../README.md) · [Planter construction](index.ts)

The opaque wall encloses a **filled** pot, not a simulated hollow vessel. A visible inset topsoil surface, rim and tapered body share the same centre above a ground contact at (0,0,0). Width runs along X and depth along Z. Soil has a mounting datum; ornamental plant geometry has hit ownership but is not a solid barrier. The nominal 215 kg support estimate is not a real load calculation. The seed addresses crown/leaf/petal occurrences, so suppressing a blossom does not move the planting pattern.

Rib positions come from intersecting radial lines with the wall's circular or rectangular section. Crowns use golden-angle phyllotaxis and a square-root radial law for even area density; the radius contracts inside the inscribed octagon so even distant roots remain in the bed. A box footprint first stretches that law to the sides. **Density** controls spread, not quantity: use **clumps** to reduce population, including zero. The **drop** control bends the vertical envelope and lets petal tips hang down. A crown can have leaves with no flower; zero flowering removes all stems and blooms. No growing plant state, irrigation or season simulation is implied.

Near keeps flutes, petals, anthers and every leaf. Mid keeps up to four blades, central discs and anthers. Far keeps two blades and any central corolla, without inventing substitute owners. Broad curved pots retain more sides than thin floral features. Complexity scales with clumps × (blades + petals) plus wall relief. The focused suite checks the dense case and the completely empty bed; differing flower counts must not alter the physical barrier.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key         | Effect                | Domain / step          | Default   |
| ----------- | --------------------- | ---------------------- | --------- |
| `lod`       | Geometry detail       | near, mid, far         | `near`    |
| `width`     | Bed width             | 0.5 … 4 m / 0.01       | `1.9`     |
| `depth`     | Bed depth             | 0.45 … 2.8 m / 0.01    | `0.92`    |
| `height`    | Soil line             | 0.12 … 1.35 m / 0.01   | `0.55`    |
| `round`     | Elliptical bed        | on / off               | `false`   |
| `wall`      | Wall stock            | stone, wood, metal     | `stone`   |
| `taper`     | Base / upper diameter | 0.5 … 1.2 / 0.01       | `0.83`    |
| `rim`       | Lip height fraction   | 0.04 … 0.28 / 0.01     | `0.14`    |
| `ribs`      | Wall flutes           | 0 … 60 / 1             | `24`      |
| `bands`     | Decorative courses    | 0 … 4 / 1              | `1`       |
| `clumps`    | Plant crowns          | 0 … 36 / 1             | `19`      |
| `density`   | Occupied radius       | 0.04 … 1 / 0.01        | `0.94`    |
| `spread`    | Foliage reach         | 0.05 … 0.32 m / 0.01   | `0.15`    |
| `growth`    | Maximum stem rise     | 0.14 … 0.9 m / 0.01    | `0.44`    |
| `drop`      | Wilting               | 0 … 1 / 0.01           | `0.1`     |
| `blades`    | Leaves per crown      | 2 … 8 / 1              | `6`       |
| `flowering` | Bloom chance          | 0 … 1 / 0.01           | `0.86`    |
| `petals`    | Petals per bloom      | 3 … 8 / 1              | `6`       |
| `size`      | Blossom radius        | 0.024 … 0.14 m / 0.001 | `0.079`   |
| `seed`      | Variation seed        | 0 … 65535 / 1          | `137`     |
| `soil`      | Topsoil               | sRGB8                  | `#503625` |
| `leaf`      | Foliage               | sRGB8                  | `#487638` |
| `bloom`     | Petals                | sRGB8                  | `#cf2455` |
| `heart`     | Flower centre         | sRGB8                  | `#ffc542` |
| `wear`      | Surface weathering    | 0 … 1 / 0.01           | `0.13`    |
| `polish`    | Finish gloss          | 0 … 1 / 0.01           | `0.44`    |
| `metal`     | Metal coating         | sRGB8                  | `#31454d` |
| `trim`      | Fittings              | sRGB8                  | `#bf9357` |
| `stone`     | Masonry               | sRGB8                  | `#c0af97` |
| `wood`      | Timber stain          | sRGB8                  | `#935c3b` |

## Evidence

Open `/models.html?model=streetscape%2Fplanter` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Rose trough; Market tub; Meadow island; Last frost.

![Generated Flower beds & planters in the Models viewer](examples.jpg)

Rose trough, measured on the actual SDK gallery path. The stable logical inventory has 316 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |     10272 |       324624 |            6 |
| Middle |      3176 |       103104 |            6 |
| Far    |      1200 |        40176 |            4 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Flower beds & planters · Rose trough**

![Flower beds & planters, Rose trough, rendered in the asset inspector](../previews/hd/planter.jpg)
