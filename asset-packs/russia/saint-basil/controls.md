# Saint Basil’s Cathedral controls

[Cathedral builder](README.md) · [Schema](parameters.ts) · [Examples](gallery.ts)

All entries are editable. Distances are in metres, counts are integral, colours are opaque sRGB swatches. Fractions have no units. A count with endpoints 0 and 1 is an installation switch. Geometry and material quality are independent Models controls.

## Representation

The optional Boolean `interior` defaults to false. Enable it for the [two occupied levels](README.md#occupied-gallery) and the bell vestibule when installed.

| Parameter | Meaning         | Default | Domain            |
| --------- | --------------- | ------- | ----------------- |
| `lod`     | Geometry detail | `near`  | near, mid, far    |
| `seed`    | Variation seed  | `1561`  | 1 … 99999; step 1 |

## Plan and towers

| Parameter   | Meaning                            | Default | Domain                 |
| ----------- | ---------------------------------- | ------- | ---------------------- |
| `spacing`   | Principal chapel axis              | `15`    | 14 … 19 m; step 0.25   |
| `diagonal`  | Diagonal radius / axis             | `0.94`  | 0.84 … 1.09; step 0.01 |
| `breadth`   | Chapel wall breadth                | `1`     | 0.82 … 1.12; step 0.01 |
| `mainRise`  | Large church spring above platform | `19.5`  | 16 … 23 m; step 0.25   |
| `minorRise` | Small church spring above platform | `10.5`  | 8 … 14 m; step 0.25    |
| `westRise`  | West drum height offset            | `0.5`   | -2 … 2 m; step 0.25    |
| `eastRise`  | East drum height offset            | `-0.5`  | -2 … 2 m; step 0.25    |
| `central`   | Central octagon to tent            | `23`    | 20 … 29 m; step 0.25   |
| `tent`      | Central tent rise                  | `12.5`  | 10 … 26 m; step 0.25   |
| `bell`      | Belfry rise to tent                | `21`    | 15 … 25 m; step 0.25   |
| `bellRoof`  | Belfry roof rise                   | `13`    | 8 … 19 m; step 0.25    |
| `bellGap`   | Bell stand-off                     | `2.5`   | 1 … 7 m; step 0.25     |
| `belfry`    | Install detached bell tower        | `1`     | 0 … 1; step 1          |
| `chapel`    | Install lower St Basil chapel      | `1`     | 0 … 1; step 1          |

## Porches and galleries

| Parameter | Meaning                 | Default | Domain                   |
| --------- | ----------------------- | ------- | ------------------------ |
| `plinth`  | Upper gallery threshold | `4.2`   | 3.2 … 4.8 m; step 0.1    |
| `arcade`  | Height above threshold  | `5.5`   | 4.8 … 6.8 m; step 0.1    |
| `bays`    | Arcade bays per side    | `11`    | 9 … 15; step 1           |
| `stairs`  | Maximum riser           | `0.18`  | 0.14 … 0.21 m; step 0.01 |
| `porch`   | Porch tent rise         | `6.8`   | 4 … 9 m; step 0.1        |
| `portal`  | Paired entry width      | `3.2`   | 2 … 3.8 m; step 0.1      |
| `arch`    | Arch cusp               | `0.23`  | 0 … 1; step 0.01         |
| `bars`    | Window horizontal bars  | `3`     | 0 … 6; step 1            |
| `lights`  | Tower light width / bay | `0.27`  | 0.19 … 0.39; step 0.01   |

## Spun and glazed stock

| Parameter   | Meaning                   | Default | Domain                 |
| ----------- | ------------------------- | ------- | ---------------------- |
| `capRadius` | Onion breadth             | `1.08`  | 0.84 … 1.16; step 0.01 |
| `swelling`  | Onion shoulders           | `0.85`  | 0.6 … 1; step 0.01     |
| `capRise`   | Onion height / width      | `1.12`  | 0.8 … 1.42; step 0.01  |
| `twist`     | Sweep of helical seams    | `1`     | 0.35 … 1.35; step 0.01 |
| `lobes`     | Pairs of radial gores     | `8`     | 5 … 10; step 1         |
| `flute`     | Embossed flutes           | `0.08`  | 0 … 0.14; step 0.01    |
| `diamonds`  | Rows of lozenge scales    | `8`     | 6 … 12; step 1         |
| `ridges`    | Chevron amplitude         | `0.43`  | 0.1 … 0.63; step 0.01  |
| `cross`     | Cross and stem scale      | `1`     | 0.65 … 1.45; step 0.01 |
| `lines`     | White facade fillet scale | `1`     | 0.65 … 1.45; step 0.01 |
| `arches`    | Central scalloped courses | `3`     | 2 … 4; step 1          |
| `tiles`     | Tent enamel courses       | `12`    | 6 … 16; step 1         |

## Material and condition

| Parameter | Meaning                | Default   | Domain             |
| --------- | ---------------------- | --------- | ------------------ |
| `red`     | Red brick              | `#b6402b` | #000000 … #ffffff  |
| `lime`    | Lime borders           | `#ffeed1` | #000000 … #ffffff  |
| `stone`   | Plinth ashlar          | `#d4b39e` | #000000 … #ffffff  |
| `green`   | Malachite enamel       | `#137354` | #000000 … #ffffff  |
| `leaf`    | Gold leaf              | `#ffbc33` | #000000 … #ffffff  |
| `cobalt`  | Cobalt enamel          | `#1261ab` | #000000 … #ffffff  |
| `scarlet` | Vermilion enamel       | `#de3429` | #000000 … #ffffff  |
| `white`   | Ivory enamel           | `#fff5df` | #000000 … #ffffff  |
| `sky`     | Turquoise tiles        | `#27858a` | #000000 … #ffffff  |
| `metal`   | Leaf metallic response | `0.8`     | 0.4 … 1; step 0.01 |
| `age`     | Fading                 | `0.09`    | 0 … 1; step 0.01   |
| `grime`   | Dust deposits          | `0.08`    | 0 … 1; step 0.01   |
| `wear`    | Flaked pigment         | `0.07`    | 0 … 1; step 0.01   |
| `rust`    | Metal corrosion        | `0.04`    | 0 … 1; step 0.01   |
| `broken`  | Broken window fraction | `0`       | 0 … 1; step 0.01   |
| `haze`    | Glass haze             | `0.11`    | 0 … 1; step 0.01   |

## Simulation

| Parameter      | Meaning      | Default | Domain      |
| -------------- | ------------ | ------- | ----------- |
| `destructible` | Destructible | `false` | false, true |
