# Coat tree

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A standing hall tree carries staggered radial hooks, turned knobs and splayed feet with an optional umbrella hoop.

![Gallery: Vestibule](view.jpg)

![Gallery: Bistro](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.coat-tree`** and yields `furniture:kind.coat-tree`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `column`, `leg`, `hook`, `base`, `foot`, `cap`, `hoop`, `spoke`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 65 part nodes, 47 static contact proxies, 4 support ports and 9 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Vestibule**: Dark turned stock with metal umbrella ring.
- **Bistro**: Eight high hooks, bent legs and no hoop.
- **Studio**: Low light stand and a compact hook crown.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Vestibule**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                        | Gallery default | Domain             | Step  |
| ---------- | ------------------------------ | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail                | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                      | `0.63`          | 0.44 to 0.89       | 0.01  |
| `height`   | Height (m)                     | `1.83`          | 1.28 to 2.57       | 0.01  |
| `depth`    | Depth (m)                      | `0.62`          | 0.43 to 0.87       | 0.01  |
| `rounding` | Edge easing                    | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                    | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock                | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss                  | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear                   | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast         | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief              | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                     | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge                  | `1`             | 0.65 to 1.35       | 0.01  |
| `metal`    | Fittings                       | `#ad8549`       | #000000 to #ffffff | 1     |
| `feet`     | Feet                           | `4`             | 3 to 6             | 1     |
| `hooks`    | Upper hooks                    | `6`             | 3 to 10            | 1     |
| `lower`    | Lower hooks                    | `3`             | 0 to 7             | 1     |
| `lift`     | Hook lift / height             | `0.106`         | 0.045 to 0.16      | 0.001 |
| `reach`    | Upper hook extension / width   | `0.44`          | 0.25 to 0.54       | 0.01  |
| `hoop`     | Umbrella hoop diameter / width | `0.72`          | 0 to 0.96          | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3728      | 3360     | 103008       | 56             | 3     | 5456                 |
| Mid   | 1984      | 2016     | 60288        | 56             | 3     | 2944                 |
| Far   | 768       | 862      | 25296        | 47             | 3     | 1088                 |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "coat-tree"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcoat-tree`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Coat tree · Vestibule · native Babylon HD](context.jpg)

**Coat tree · Vestibule** · 3,728 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
