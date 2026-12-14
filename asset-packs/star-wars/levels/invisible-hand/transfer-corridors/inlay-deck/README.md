# Invisible Hand · inlay deck

[Transfer kit and parameter reference](../README.md#controls) · [Plate construction](index.ts)

| Transfer ring                                              | Service plating                                       |
| ---------------------------------------------------------- | ----------------------------------------------------- |
| ![Interrupted roundel and pale safety dashes](roundel.jpg) | ![Pale outside lanes and dark inner plates](lane.jpg) |

Choose **Invisible Hand · Inlay deck**, or call `buildTransferPart("deck", 0, edits)`. The receiver is the centre of the actual walk plane. On a ramp its normal follows the grade. A loose cassette adds a 6 cm backing below the floor; a fitted cassette uses the native floor instead. Optical stamps and joints are not separate collision planes.

- `pitch`, `width` and `profile` set the preview length and floor chord. `tiles` divides only the interior; both outer lanes always occupy one sixth of the clear chord. `joint` is the gap in metres.
- `inlays` controls roundel diameter and `stroke` its band. Set the diameter to zero to omit it. `dashes` and `rowsAcross` independently control each safety stencil. Each stair tread uses a nosing instead of a crowded stamp.
- `deck`, `tile`, `stamp`, `roughness` and `wear` affect the substrate, edge and paint.

Default triangles: 534 / 386 / 70. The far representation omits dash groups and some subdivisions while retaining the edge lanes, central mark, mount and backing. Each visible tile, side, ring and stencil group has its own semantic range.

## Babylon HD inspection

![Inlaid passage floor](../../../review/hand-inlay-deck.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)
