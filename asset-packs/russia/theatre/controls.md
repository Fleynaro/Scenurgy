# Theatre · construction controls

[Builder and illustrated examples](README.md) · [Source schema](parameters.ts)

These are the public physical pins of `decodeTheatre`. Omitted values use
the defaults below. Unknown keys, values off the declared grid and invalid
types are rejected. Metric dimensions are measured before fitting. Ratios
are unitless. Colours are integers 0–16777215 (hex swatches below).

Models additionally supplies **seed** (1–99999, step 1, initial example
3149), **lod** (near, mid, far; initially near) and **destructible**
(boolean, off). Do not pass these or the renderer's geometry or material
quality in the provider recipe. Receiver-owned actions are listed in
[Runtime](README.md#runtime).

### Massing and roofs

| Key | Physical meaning | Default | Range or choices | Increment |
| --- | --- | --- | --- | --- |
| `interior` | Open doors, auditorium and galleries | false | boolean | - |
| `width` | Auditorium width | 40 m | 23–72 m | 0.5 m |
| `depth` | Body depth | 32 m | 15–65 m | 0.5 m |
| `height` | Height above landing | 17 m | 10–29 m | 0.25 m |
| `plinth` | Landing elevation | 1.2 m | 0.2–3 m | 0.1 m |
| `wing` | Each wing width | 8 m | 0–26 m | 0.25 m |
| `setback` | Wing setback | 0.5 m | 0–9 m | 0.25 m |
| `flank` | Wing height / hall | 0.94 | 0.52–1 | 0.01 |
| `flyRise` | Fly tower rise | 5 m | 0–15 m | 0.25 m |
| `flyWidth` | Fly tower width / hall | 0.65 | 0.25–0.95 | 0.01 |
| `flyDepth` | Fly tower length / hall | 0.38 | 0.15–0.5 | 0.01 |
| `vents` | Stage louvres | 6 | 0–14 | 1 |
| `penthouse` | Front attic height | 6.25 m | 0–10 m | 0.25 m |
| `upperWidth` | Attic width / hall | 0.93 | 0.35–1 | 0.01 |
| `upperRise` | Upper pediment rise | 4.75 m | 0–9 m | 0.25 m |
| `dormers` | Attic lights | 12 | 0–18 | 1 |
| `eave` | Eaves projection | 0.34 m | 0.06–1 m | 0.01 m |
| `parapet` | Roof parapet height | 0.52 m | 0.12–1.8 m | 0.01 m |

### Order and tiers

| Key | Physical meaning | Default | Range or choices | Increment |
| --- | --- | --- | --- | --- |
| `axes` | Column axes | 8 | 3–12 | 1 |
| `span` | Portico width / hall | 0.96 | 0.42–1 | 0.01 |
| `porch` | Portico projection | 6 m | 2–10 m | 0.1 m |
| `bow` | Extra bow at centre | 0 m | 0–4 m | 0.1 m |
| `spring` | Base height / hall | 0 | 0–0.38 | 0.01 |
| `rise` | Top of order / hall | 0.84 | 0.55–1 | 0.01 |
| `fascia` | Entablature depth | 1.2 m | 0.35–4.5 m | 0.05 m |
| `pediment` | Portico gable rise | 3.75 m | 0–8 m | 0.25 m |
| `fan` | Fanlight fill | 0 | 0–1 | 0.01 |
| `barrel` | Arcade camber | 0 m | 0–1.2 m | 0.01 m |
| `shape` | Column section | round | round / square | — |
| `pair` | Shafts at each axis | 1 | 1–2 | 1 |
| `shaft` | Shaft diameter | 1.25 m | 0.3–2.3 m | 0.05 m |
| `taper` | Shaft diminution | 0.1 | 0–0.26 | 0.01 |
| `flutes` | Flutes per shaft | 12 | 0–24 | 1 |
| `capital` | Capital projection | 0.72 | 0–1 | 0.01 |
| `volutes` | Capital relief | 0.67 | 0–1 | 0.01 |
| `dentils` | Dentil pitch (zero omits) | 0.49 m | 0–1.4 m | 0.01 m |
| `crest` | Pediment relief | 0.9 | 0–1 | 0.01 |
| `crowns` | Pier crown relief | 0 | 0–1 | 0.01 |
| `loggia` | Side loggia projection | 0 | 0–1 | 0.01 |
| `step` | Stair riser target | 0.16 m | 0.12–0.22 m | 0.01 m |
| `tread` | Stair going | 0.37 m | 0.24–0.6 m | 0.01 m |
| `stairSpan` | Stair width / porch | 1 | 0.35–1 | 0.01 |

### Openings and lighting

| Key | Physical meaning | Default | Range or choices | Increment |
| --- | --- | --- | --- | --- |
| `baseHeight` | Entrance storey | 4 m | 3.3–6.3 m | 0.05 m |
| `doors` | Paired storm doors | 5 | 1–9 | 1 |
| `doorWidth` | Pair width | 2.15 m | 1.4–3.2 m | 0.05 m |
| `doorHeight` | Door height | 2.8 m | 2.2–3.8 m | 0.05 m |
| `panels` | Panels per leaf | 3 | 0–5 | 1 |
| `posters` | Playbills per wing | 1 | 0–4 | 1 |
| `lampPower` | Sconce rating | 1.3 | 0–5 | 0.05 |
| `lamps` | Canopy lights per opening | 1 | 0–3 | 1 |
| `storeys` | Secondary window rows | 2 | 1–4 | 1 |
| `stacks` | Stacks per wing | 2 | 1–6 | 1 |
| `side` | Stacks on each return | 6 | 0–11 | 1 |
| `rear` | Service windows across rear | 7 | 0–14 | 1 |
| `foyerRows` | Glazed foyer registers | 2 | 1–3 | 1 |
| `foyerWidth` | Foyer pane / bay | 0.5 | 0.26–0.98 | 0.01 |
| `foyerHeight` | Foyer pane / register | 0.76 | 0.38–0.99 | 0.01 |
| `sideGlass` | Secondary pane / bay | 0.46 | 0.22–0.86 | 0.01 |
| `roundness` | Window arch curvature | 0.78 | 0–1 | 0.01 |
| `jamb` | Surround width | 0.14 m | 0.04–0.38 m | 0.01 m |
| `bars` | Mullions | 1 | 0–6 | 1 |
| `transoms` | Transoms | 2 | 0–8 | 1 |
| `courses` | Rustication courses | 9 | 0–22 | 1 |
| `ribs` | Return pier projection | 0.18 | 0–1 | 0.01 |
| `pilasters` | Facade pilaster projection | 0.2 | 0–1 | 0.01 |

### Condition

| Key | Physical meaning | Default | Range or choices | Increment |
| --- | --- | --- | --- | --- |
| `age` | Lime fade | 0.1 | 0–1 | 0.01 |
| `grime` | Surface grime | 0.1 | 0–1 | 0.01 |
| `rust` | Oxidation | 0.14 | 0–1 | 0.01 |
| `wear` | Surface erosion | 0.12 | 0–1 | 0.01 |
| `cracks` | Masonry fissures | 0.02 | 0–1 | 0.01 |
| `broken` | Missing glazing | 0 | 0–1 | 0.01 |
| `abandonment` | Shuttering and bill loss | 0 | 0–1 | 0.01 |
| `glassHaze` | Glass contamination | 0.08 | 0–1 | 0.01 |
| `scatter` | Stone lot variation | 0.12 | 0–1 | 0.01 |
| `roughness` | Wall roughness | 0.8 | 0.35–1 | 0.01 |

### Finishes

| Key | Physical meaning | Default | Range or choices | Increment |
| --- | --- | --- | --- | --- |
| `finish` | Wall substrate | plaster | plaster / stone / concrete / brick | — |
| `face` | Wall colour | #e9c78c | sRGB24 | 1 |
| `podium` | Lower course colour | #c59564 | sRGB24 | 1 |
| `stone` | Cut stone | #e9dbc2 | sRGB24 | 1 |
| `trim` | Mouldings and capitals | #fff7dc | sRGB24 | 1 |
| `column` | Columns | #f8f0d7 | sRGB24 | 1 |
| `base` | Plinth and treads | #716056 | sRGB24 | 1 |
| `joinery` | Doors | #744025 | sRGB24 | 1 |
| `frame` | Window sash | #e3decc | sRGB24 | 1 |
| `glazing` | Glass | #426075 | sRGB24 | 1 |
| `rail` | Wrought metal | #483b32 | sRGB24 | 1 |
| `gilding` | Crest metal | #9d7746 | sRGB24 | 1 |
| `roof` | Roof metal | #5d6466 | sRGB24 | 1 |
| `playbill` | Poster field | #8d2c27 | sRGB24 | 1 |
| `glow` | Lamp diffuser | #ffda96 | sRGB24 | 1 |
