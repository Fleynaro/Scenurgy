# Invisible Hand · portal rib

[Transfer kit and parameter reference](../README.md#controls) · [Hoop construction](index.ts)

| Transfer lintel                                                   | Service arch                                             |
| ----------------------------------------------------------------- | -------------------------------------------------------- |
| ![Default chamfered rib with two warm overhead lamps](lintel.jpg) | ![Wider dark haunches and larger amber lenses](arch.jpg) |

Choose **Invisible Hand · Portal rib** in Models, or call `buildTransferPart("rib", 0, edits)`. This hoop never closes a door. It starts just inside a bay and ends before the next bay's fittings. Both wall shoes have distinct required back ports and a section witness. Align both shoes, not the centre of an empty doorway. The normalized arch contribution is capped against the measured local chord so the narrow crown of a vault cannot invert.

- `width`, `height`, `profile` and `pitch` supply the preview aperture. Give the builder a receiving bay to use the existing section instead.
- `ribSize` controls longitudinal coverage, `projection` sets jamb depth, `arch` fills the upper haunch, `amber` scales or removes the recess, `downlights` counts overhead housings.
- `wall`, `frame`, `lens`, `light`, `glow`, `wear` and `roughness` change the paint, practical lights and aged finish.

Each foot, console, lens, pilot and downlight has an authored identity. LOD0/1/2 measure 500/316/252 triangles on the first preset. Trim and small lights simplify without changing the two attachment poses or the structural contact.

## Babylon HD inspection

![Chamfered transfer opening](../../../review/hand-portal-rib.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)
