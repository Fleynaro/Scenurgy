# Tiered fountain

[Public Space](../README.md) · [Local builder](index.ts) · [SDK construction and LOD policy](../workshop/README.md) · [Tests](../../../tests/integration/assets/public-space.test.ts)

Open coping, stacked dishes, fill plane and measured water arcs with moving spray. Set fill to zero for a drained basin. Provider `public-space:make.fountain` returns one `public-space:kind.fountain` at a local origin on the support plane. Units are metres, Y up, +Z towards the front. See [pack requirements](../AGENTS.md).

## Construction and limits

Y is the axis of the pool. The floor is 23% of casing height and hosts a hollow lined wall, a separate lip and a tapered stem. Raised dishes share the free height; each succeeding radius is 71% of the previous one. The feed position is a host datum, not a plumbing system. At zero fill all water and streams disappear, while the orifices remain. The stream setting is an upper radius, reduced at crowded nozzle rings. Each 16-segment parabola clears the outer lip of each dish by solving for the required midpoint lift and adding the requested extra lift. Tiny medallions are near-only and light bands disappear at distance. The builder stores the solved spray envelope, not a particle emitter or fluid solver.

The translucent closed pools share the authored level with each jet's
landing calculation. Their hidden lower caps are seated 3 mm inside the stone,
not coplanar with it. This avoids a radial depth pattern through the water
without adding geometry or moving the visible surface. Water contributes no
solid proxy. The [vertex checks](../../../tests/integration/assets/fountain-waterline.test.ts)
exercise a dry fountain, one-percent fill and full fill at each LOD.

Representative surface addresses (when enabled): `basin.foundation`, `basin.casing`, `basin.coping`, `tower.shaft`, `dish0.tray`, `jet0.orifice`, `jet0.stream`. Every displayed occurrence maps to its own surface slot even when a draw binds many siblings. The default preparation declares 72 logical nodes, 70 static proxies, 1 required ground contact and 1 optional reference port. The [workshop](../workshop/README.md) explains physical approximations, optical bindings, bounds, failure cases, deterministic replay and the absence of damage rules.

## After building in Models

Turn the **Nozzle ring azimuth** after building. Every outlet and its
corresponding visible water arc share one rotary distributor; the basin,
raised bowls and stem stay fixed. A drained basin can still turn the empty
orifices. Zero nozzles means no distributor. Luminous bands share one circuit
until the far representation omits them.

**Pump flow** on a filled fountain with nozzles is a separate 0–100% live
control. Select a stream to meter all the jets; select the metal outlet to
turn the ring. With the pump off, use the interaction panel to restart it.
The last airborne water travels to the pool before the jets vanish. The
level is a separate build setting: stopping the feed does not empty the bowls.
The fixed-head spray retains its collision-clear trajectory. Travelling bands
of aerated water and impact ripples are a [visual approximation](../../../apps/client/gallery/rendering/README.md#moving-water),
not pressure or mass simulation. No time slider is needed.

## Actual Models previews

![Four generated Tiered fountain variants, in preset order](examples.jpg)

Run `npm run dev` from the repository root. Open `/models.html?model=public-space%2Ffountain`, select near detail, Day, Grid off and the default perspective, then Save PNG. Tiles are native browser renders in row-major order, cropped and reduced; set `&preset=Promenade` to select the first. Presets edit ordinary controls. There is no hidden style selector or random scene seed.

- **Promenade**: Twin stone dishes with a radial fan.
- **Copper lily**: Patinated copper on a shallow dark pool.
- **Dried court**: A drained three-tier monument.
- **Halo**: Inlaid steel bowl, low centre and high jets.

## Measured cost

Triangles and actual position, normal and index bytes for the default preset. Draws are batched by used appearance, not by part.

| LOD  | Triangles |  Bytes | Draws |
| ---- | --------: | -----: | ----: |
| Near |     11328 | 350832 |     4 |
| Mid  |      7408 | 232464 |     4 |
| Far  |      4272 | 138384 |     4 |

## Complete controls

Ranges are inclusive; the quantum is measured from the minimum. Packed colours are sRGB. The editor requires all values. A new SDK request may omit stock settings; a stored recipe must contain every setting except presentation-only `lod`. Optional parts retain their settings when disabled.

| Key         | Meaning                             | Domain / step            | Default   |
| ----------- | ----------------------------------- | ------------------------ | --------- |
| `lod`       | Geometry detail                     | near, mid, far           | `near`    |
| `radius`    | Outer basin radius                  | 0.75 … 4 m / 0.01        | `1.85`    |
| `height`    | Basin wall height                   | 0.28 … 0.95 m / 0.01     | `0.48`    |
| `thickness` | Wall / radius                       | 0.06 … 0.22 / 0.01       | `0.11`    |
| `lip`       | Coping height                       | 0.025 … 0.14 m / 0.005   | `0.065`   |
| `courses`   | Coping bands                        | 0 … 4 / 1                | `2`       |
| `rings`     | Wall medallions                     | 0 … 32 / 1               | `16`      |
| `shell`     | Basin material                      | stone, metal             | `stone`   |
| `centre`    | Column material                     | stone, trim, metal       | `stone`   |
| `rise`      | Nozzle above coping                 | 0.45 … 3.2 m / 0.01      | `1.75`    |
| `stem`      | Column radius / basin radius        | 0.04 … 0.13 / 0.005      | `0.075`   |
| `tiers`     | Raised dishes                       | 0 … 3 / 1                | `2`       |
| `reach`     | Largest dish / basin radius         | 0.26 … 0.46 / 0.01       | `0.39`    |
| `jets`      | Radial jets                         | 0 … 20 / 1               | `12`      |
| `spread`    | Jet landing / free pool radius      | 0.72 … 0.93 / 0.01       | `0.82`    |
| `arc`       | Extra halfway lift above clear path | 0.2 … 1.8 m / 0.01       | `0.68`    |
| `stream`    | Jet radius                          | 0.008 … 0.033 m / 0.001  | `0.016`   |
| `phase`     | Jet azimuth                         | 0 … 359 ° / 1            | `0`       |
| `fill`      | Filled fraction                     | 0 … 1 / 0.01             | `0.79`    |
| `luminous`  | Illuminated wall bands              | false, true              | `false`   |
| `water`     | Water tint                          | sRGB8 #000000 to #FFFFFF | `#58C5D2` |
| `light`     | Luminescent inlays                  | sRGB8 #000000 to #FFFFFF | `#80DFED` |
| `emission`  | Inlay emission                      | 0 … 3 × / 0.05           | `0.75`    |
| `stone`     | Stone                               | sRGB8 #000000 to #FFFFFF | `#D5BD9A` |
| `wear`      | Weathering                          | 0 … 1 / 0.01             | `0.11`    |
| `polish`    | Polish                              | 0 … 1 / 0.01             | `0.41`    |
| `metal`     | Frame enamel                        | sRGB8 #000000 to #FFFFFF | `#29494C` |
| `trim`      | Anodized fittings                   | sRGB8 #000000 to #FFFFFF | `#CE9849` |

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Tiered fountain · Promenade**

![Tiered fountain, Promenade, rendered in the asset inspector](../previews/hd/fountain.jpg)
