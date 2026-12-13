# Theed · Vault bay

[Hangar](../README.md) · [Geometry](index.ts) · [Ranges and defaults](../controls.ts)

| Palace span                            | Pointed arcade                               |
| -------------------------------------- | -------------------------------------------- |
| ![Two-shaft palace bay](reference.jpg) | ![Four flutes and tall crown](variation.jpg) |

Use `buildTheedModule("vault", lod, controls, terminalFrame)` or `/models.html?model=star-wars%2Ftheed-vault-bay`. Put the origin at the floor centre, +Y up, +Z longitudinal. The intrados is `spring + rise × (1 − |2x/span|^archPower)` with 24 fixed chords. Adjacent modules share the exact profile and contact edges; set `terminalFrame` to false except on the last bay. Named sockets are `aft`, `fore`, `floor`, `west` and `east`.

`span` 42–70 m, `pitch` 11–16 m, `spring` 14–26 m, `rise` 1–12 m and `archPower` 1.1–3.5 vary the section continuously. `ribWidth` controls depth along the building and `ribDrop` its projection below the ceiling. `pier` sets the stone face. `flutes` 1–5, `lights` 0–5 and `lampLength` 0.65–2.3 m detail each station; lamp length is limited by spacing. `stone`, `alloy`, `light`, `glow` and `wear` modulate the surfaces.

The default terminal span has **4,380 / 2,540 / 1,068 triangles** across `lod` 0/1/2. The rib and arches stay structural; courses, collars, guards and tube resolution simplify. Individual glass, stems and brackets retain separate surface identities. Reproduce via the [shared checks and camera notes](../README.md#evidence-and-limits).

## Babylon HD inspection

![Single vaulted hangar bay](../../../../review/theed-vault-bay.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)
