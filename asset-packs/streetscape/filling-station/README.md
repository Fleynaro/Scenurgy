# Filling stations

[Streetscape](../README.md) · [Native provider](index.ts) · [Survey](../construction/README.md) · [Review plan](../previews/hd/city.json)

![Four editable filling-station examples](examples.jpg)

[A Los Angeles forecourt](https://www.loopnet.com/Listing/2503-W-Pico-Blvd-Los-Angeles-CA/32896269/) informed the arrangement of coloured canopy edges, corner price sign, recessed retail and drive aisles. Names, livery and geometry are original. Local +Z faces the street. The level 22 m apron is 13 + (islands − 1) × pitch metres wide; `islands` 1–4 (2), `pitch` 5–7 m (6). There is a distinct `aisle` datum per through lane and a pair of pump datums per cabinet. The 1.55 m raised islands leave at least 3.45 m clear between neighbours. The price sign has its own outer strip. Reserve the approach in addition to the pad.

`clearance` 3.7–5.2 (4.4 m), `band` 0.5–1 (0.72 m) and `roofDepth` 7–10 (8 m) describe the roof. `paired` toggles the second cabinet on each island. `barriers`, `markings`, `kiosk`, `pylon` and `signRight` default on. `boardHeight` 4–8 (5.8 m) sets the price totem. Enamel, fascia, markings and concrete have independent tints; canopy and display lighting is emissive rather than baked into the ground. Near adds handles, hoses, door guard sleeves and market signage, Mid retains the raised entry, crosswalk, pricing and faceplates, Far retains architecture. This is static street stock with light controls, not a fuel simulation or an enterable store.

All dimensions are metres. The class `filling-station` is available through the Vector resolver as well as Models. Read the control table in [index.ts](index.ts) for exact sRGB defaults and step intervals. Wear and polish are unit fractions. The pack checks controls before allocation, seals the semantic inventory, and batches by substrate. The [street tests](../../../tests/integration/assets/streetscape.test.ts) exercise every example and two held-out settings, checking real Near/Mid/Far buffers, stable supports, contacts and triangle owners. See [review](../previews/hd/README.md#city-stock) for reproduction. No runtime fracture or mobile timing claim.
