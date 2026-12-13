# Indoor props

[Pack guide](../README.md) · [Indoor inventory and scope](../../docs/INDOOR_OBJECTS_CATALOG.md) · [Builder requirements](AGENTS.md)

The optional [Site connector](site-stock.ts) supplies `props:Hamper`, `props:Pail` and `props:TravelChest` as separate storage choices. Local palette, period and richness vary basket coverage, bail angle, coffer trim and hardware. The connector measures indexed ground-bearing faces at both detail tiers before admission; no universal support port is assumed for other Gallery articles. See [furnishing a measured room](../levels/site/README.md).

Hosts can explicitly install the separately versioned
`staticDisplaySiteStock` from the [display connector](site-display.ts) for new Site worlds. The
[standing sandglass](decor/hourglass/README.md#optional-site-stock) projects
its qualified sand, glass and frame substrates through the ordinary Site
contract without a core material alias. It does not become an active
Standard supplier, receive a mounting/clock/illumination operation or
change storage pack `props@1.0.0`.

This pack owns loose and mounted indoor objects distinct from room-scale furniture. The model library discovers the pack's trusted Gallery entry. Per-item presets are ordinary editable assignments; parts, materials, styles and eras do not select separate engines. These builders may expose independently inspectable construction evidence, but the Gallery entry does not grant World placement.

## Kitchen

[Kettle](kitchen/kettle/README.md) · [Saucepan](kitchen/saucepan/README.md) · [Frying pan](kitchen/frying-pan/README.md) · [Stockpot](kitchen/stockpot/README.md) · [Colander](kitchen/colander/README.md) · [Cutting board](kitchen/cutting-board/README.md) · [Rolling pin](kitchen/rolling-pin/README.md) · [Whisk](kitchen/whisk/README.md) · [Ladle](kitchen/ladle/README.md) · [Grater](kitchen/grater/README.md)

Each item folder records defaults, parts, geometry budgets, actual generated images and a reproducible viewer link. `npm exec vitest run tests/integration/assets/homewares.test.ts` checks the registered construction contracts and held-out combinations.

## Additional categories

[Tableware](tableware/README.md) · [Electronics](electronics/README.md) · [Workshop](workshop/README.md) · [Appliances](appliances/README.md)

[Housekeeping](housekeeping/README.md) · [Bathroom](bath/README.md)

[Lighting](lighting/README.md)

[Decor](decor/README.md) · [Soft goods](soft-goods/README.md)

[Office objects](office/README.md)
