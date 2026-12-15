# Figurative monument

[Public Space](../README.md) · [Builder](index.ts) · [Four capture recipes](../previews/hd/statue.json) · [Tests](../../../tests/integration/assets/public-space.test.ts)

![Orator, Scholar, Wayfarer and Lookout](examples.jpg)

This is a static, original civic sculpture, not a spawn, animation or NPC.
Use `public-space:make.statue` for a clothed figure; [memorial](../memorial/README.md)
remains a separate architectural spire. Y is up, +Z is the front of the plinth.
The local origin is the centre of the lowest granite course at grade. The editor
offers four starting points, not four hard-coded profiles.

- Change `width` (2.1–4.4 m), `round`, `steps` (1–6), `rise` (0.07–0.25 m)
  and `drum` (0.45–2.85 m) independently. The upper slab supports the feet even
  when the figure is enlarged on a compact plinth.
- `stature` (1.65–3.85 m) scales body stations. `build`, `stride` and `gesture`
  are unit fractions. A reader holds an open book with both hands; otherwise
  one arm gestures while the other can hold a walking staff. The mantle can
  be omitted or fluted with 5–12 folds. The plaque bears abstract relief,
  not a claim about a real person.
- Choose metal, trim or stone for the cast, then adjust sRGB finishes, weathering
  and polish. Near adds plaque fasteners; Mid preserves the dedication and face;
  Far retains the stepped base, stance, coat, silhouette and major accessories.
  The [pack table](../README.md) measures distance levels and separate inspection tiers.
- The cast exposes the sole, face and hand datums and independent triangle owners
  such as `head.face`, `west.sleeve` and `base.plate`. Its conservative structure is
  static. It has no skeleton, live interaction, simulated fracture or moving joints.
  The city planner reserves the central island of selected squares and keeps
  the paths and crossing clear. Zero optional detail disables this embellishment.

Reproduce the four views using the pack review command with the four-view recipe above,
a fresh destination and `SCENURGY_REVIEW_WIDTH=640`.
