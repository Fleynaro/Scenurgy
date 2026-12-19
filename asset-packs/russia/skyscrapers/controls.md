# Moscow high-rise controls

[Skyscrapers builder](README.md) · [Schema](parameters.ts) · [Examples](gallery.ts)

All entries are editable. Distances are in metres, counts are integral, colours are opaque sRGB swatches. Fractions have no units. A count with endpoints 0 and 1 is an installation switch. Geometry and material quality are independent Models controls.


## Representation

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `lod` | Geometry detail | `near` | near, mid, far |
| `seed` | Variation seed | `1214` | 1 … 99999; step 1 |

## Complex and podium

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `interior` | Open retail podium and occupiable tower plates | `false` | Boolean, subject to the [shaft constraints](README.md#fitting-a-vertical-stair) |
| `height` | Height including podium and crown | `255` | 45 … 450 m; step 1 |
| `floors` | Tower floor bands | `54` | 8 … 105; step 1 |
| `width` | Typical floor width | `47` | 18 … 90 m; step 1 |
| `depth` | Typical floor depth | `47` | 18 … 90 m; step 1 |
| `towers` | Shafts on one podium | `1` | 1 … 3; step 1 |
| `gap` | Shaft clear spacing | `9` | 0 … 42 m; step 1 |
| `stagger` | Companion setback | `4` | -36 … 36 m; step 1 |
| `secondary` | Second shaft height fraction | `0.8` | 0.3 … 1; step 0.001 |
| `tertiary` | Third shaft height fraction | `0.55` | 0.25 … 1; step 0.001 |
| `secondaryFloors` | Second floor bands (0 auto) | `0` | 0 … 105; step 1 |
| `tertiaryFloors` | Third floor bands (0 auto) | `0` | 0 … 105; step 1 |
| `companion` | Companion plan scale | `0.85` | 0.5 … 1.15; step 0.01 |
| `mirror` | Mirror alternating shafts | `0` | 0 … 1; step 1 |
| `podium` | Podium height | `12` | 4 … 26 m; step 0.5 |
| `projection` | Plaza extension | `9` | 2 … 30 m; step 0.5 |
| `lobby` | Retail and lobby levels | `2` | 1 … 6; step 1 |
| `canopy` | Entrance canopy projection | `4` | 0.5 … 8 m; step 0.5 |

## Floor plate

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `roundness` | Rounded corner / half span | `0.035` | 0.01 … 0.98; step 0.005 |
| `pinch` | Back narrowing | `0` | 0 … 0.65; step 0.01 |
| `twist` | Continuous rotation | `-153` | -240 … 240 °; step 1 |
| `taper` | Narrowing at the crown | `0.04` | 0 … 0.58; step 0.01 |
| `waist` | Mid-height bulge | `0.02` | -0.22 … 0.23; step 0.01 |
| `tiers` | Independent vertical blocks | `1` | 1 … 7; step 1 |
| `deckBias` | Concentrate steps toward roof | `0` | -0.7 … 0.7; step 0.01 |
| `setback` | Stepped contraction | `0` | 0 … 0.5; step 0.01 |
| `bias` | Keep one edge aligned | `0` | -1 … 1; step 0.01 |
| `shift` | Alternating lateral displacement | `0` | 0 … 0.22; step 0.01 |
| `rock` | Alternating block angle | `0` | 0 … 18 °; step 1 |

## Crown and atrium

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `slope` | Roof descent across span | `0.02` | -0.28 … 0.28; step 0.01 |
| `repeatSlope` | Transfer roof fall to shoulders | `0` | 0 … 1; step 0.01 |
| `crown` | Crown above roof | `8` | 0 … 28 m; step 0.5 |
| `bow` | Crown bow | `0.87` | 0 … 1; step 0.01 |
| `service` | Roof plant footprint | `0.24` | 0 … 0.6; step 0.01 |
| `antenna` | Antenna above plant | `0` | 0 … 30 m; step 1 |
| `oval` | Elliptic bay / front span | `0` | 0 … 0.95; step 0.01 |
| `ovalHeight` | Bay / wall height | `0.87` | 0.4 … 0.98; step 0.01 |
| `ribs` | Atrium cross ties | `3` | 0 … 9; step 1 |

## Curtain wall

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `bay` | Nominal curtain module | `3.4` | 1.5 … 8 m; step 0.1 |
| `spandrel` | Insulated spandrel fraction | `0.2` | 0.08 … 0.55; step 0.01 |
| `seam` | Mullion face | `0.1` | 0.04 … 0.36 m; step 0.01 |
| `ribbon` | Continuous corner ribbons | `0.045` | 0 … 0.23; step 0.005 |
| `striped` | Alternate face stripe width | `0.25` | 0 … 0.36; step 0.01 |
| `diagonal` | Shoulder diagonal width | `0` | 0 … 3 m; step 0.1 |
| `rake` | Diagonal descent / block | `0.44` | 0.1 … 0.84; step 0.01 |
| `belt` | Mechanical belt period | `0` | 0 … 30; step 1 |
| `beltHeight` | Mechanical band / storey | `0.7` | 0.2 … 1; step 0.01 |
| `clearShare` | Vision units / coated tower glass | `0` | 0 … 1; step 0.01 |
| `use` | Behind the glazing | `office` | office, residential, retail, hotel, civic, service |

## Material and weathering

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `glassColour` | Vision glass | `#47849d` | #000000 … #ffffff |
| `panelColour` | Spandrel enamel | `#244361` | #000000 … #ffffff |
| `alloy` | Mullion alloy | `#90aab6` | #000000 … #ffffff |
| `edging` | Edge paint | `#e9e8e3` | #000000 … #ffffff |
| `base` | Podium cladding | `#717a82` | #000000 … #ffffff |
| `glassHaze` | Glazing haze | `0.04` | 0 … 1; step 0.01 |
| `variation` | Glass lot variation | `0.21` | 0 … 0.55; step 0.01 |
| `gloss` | Reflective coating | `0.75` | 0 … 1; step 0.01 |
| `grime` | Surface wear | `0.06` | 0 … 1; step 0.01 |

## Simulation

| Parameter | Meaning | Default | Domain |
| --- | --- | --- | --- |
| `destructible` | Destructible | `false` | false, true |
