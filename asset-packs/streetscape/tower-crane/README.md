# Tower cranes

[Streetscape](../README.md) · [Native provider](index.ts) · [Survey](../construction/README.md) · [Review plan](../previews/hd/city.json)

![Four editable tower-crane examples](examples.jpg)

[A Berlin building site](https://structurae.net/en/structures/zalando-headquarters-building-z) inspired the light lattice above repeated concrete floor plates. Local +X carries the jib toward the construction, local −X carries the shorter weighted arm; local Y is vertical. Support the 3.1 m square shoe and reserve the *whole* jib, counterweight and hanging block. This is a fixed survey, not lifting physics or a rotatable simulation.

`mast` 1.2–2 m (1.55), `height` 9–39 m (24), `reach` 8–34 m (16), `counter` 3–9 m (5). Diagonals alternate on each face with an axial pitch bounded by twice the mast span. `trusses` 4–14 (9) sets jib bays. `trolley` 0.25–0.96 (0.75) locates the suspended carriage as a fraction of reach, `fall` 0.08–0.8 (0.23) sets drop as a fraction of height. `cage` and `stripes` default on. `priority` and `warning` set structural and contrast colours. Near adds rails, hook and cab trim. Mid retains the climbing platform. Far keeps the lattice silhouette and separate cable, pulley and ballast.

All dimensions are metres. The class `tower-crane` is available through the Vector resolver as well as Models. Read the control table in [index.ts](index.ts) for exact sRGB defaults and step intervals. Wear and polish are unit fractions. The pack checks controls before allocation, seals the semantic inventory, and batches by substrate. The [street tests](../../../tests/integration/assets/streetscape.test.ts) exercise every example and two held-out settings, checking real Near/Mid/Far buffers, stable supports, contacts and triangle owners. See [review](../previews/hd/README.md#city-stock) for reproduction. No runtime fracture or mobile timing claim.
