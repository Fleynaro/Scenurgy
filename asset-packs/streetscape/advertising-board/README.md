# Outdoor advertising

[Streetscape](../README.md) · [Native provider](index.ts) · [Survey](../construction/README.md) · [Review plan](../previews/hd/city.json)

![Four editable advertising-board examples](examples.jpg)

[The Toronto square](https://curiocity.com/sankofa-square-celebration-toronto/) suggested an urban colour accent above head height. This is an original relief illustration and custom logotype, not copied signage or an external network surface. Local +Z faces the audience. The structure can stand on either a kerb pad or supported terrace, never in a clear walking route.

`width` 2–10 (5 m), `height` 1.5–6 (2.5 m), `clearance` 0.4–9 (3.4 m), `pair` (off) and `lamps` (on) are independent. `artwork` chooses summit (default), coast, skyline or festival, with a seeded skyline height per column. Each uses a distinct campaign: VIA trail mark, SEA twin crests, LOFT skyline or LIVE frequency motif. The graphic fits the shorter of the two drawing axes. The raised strokes, original lettering and corner detail do not add colliders. Near has controllable emissive lamps, Mid keeps the lettering, Far the frame, mounts and campaign colour.

All dimensions are metres. The class `advertising-board` is available through the Vector resolver as well as Models. Read the control table in [index.ts](index.ts) for exact sRGB defaults and step intervals. Wear and polish are unit fractions. The pack checks controls before allocation, seals the semantic inventory, and batches by substrate. The [street tests](../../../tests/integration/assets/streetscape.test.ts) exercise every example and two held-out settings, checking real Near/Mid/Far buffers, stable supports, contacts and triangle owners. See [review](../previews/hd/README.md#city-stock) for reproduction. No runtime fracture or mobile timing claim.
