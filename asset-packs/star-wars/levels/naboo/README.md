# Naboo

[Star Wars levels](../README.md) · [Theed Royal Palace](theed-palace/README.md)

The [palace assembly](theed-palace/index.ts) connects six rooms. Its subdirectories
also expose independent Models cards, so an empty hangar or a single chamber
does not require the assembled palace.

| Area                                            | Reusable pieces                                                     | Models key                         |
| ----------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------- |
| [Theed Royal Palace](theed-palace/README.md)    | Connections, galleries, [terminal doors](theed-palace/TERMINALS.md) | `star-wars/theed-palace`           |
| [Hangar](theed-palace/hangar/README.md)         | Vault, docking alcove, service deck, boarding stairs                | `star-wars/theed-palace-hangar`    |
| [Interiors](theed-palace/interiors/README.md)   | Main Foyer, Northern Hall, Federation Wing, Throne Room             | `star-wars/theed-palace-interiors` |
| [Power Core](theed-palace/power-core/README.md) | Shell, shafts, ports and deck layout                                | `star-wars/theed-power-core`       |

The [suspended walkway](../walkway/README.md) is a general-purpose deck builder,
not a private part of the Power Core. The [console](../../props/console/README.md),
[palace furniture](../../props/theed-palace/README.md),
[N-1](../../spacecraft/ships/naboo-n1-starfighter/README.md) and
[Royal Starship](../../spacecraft/ships/naboo-royal-starship/README.md)
are separate providers too.

Use the package exports, not repository paths. The existing subpaths under
`@scenurgy/star-wars-pack/levels/` are `theed-palace`, `naboo-hangar`,
`theed-palace-interiors`, `theed-palace-interiors/materials` and
`theed-power-core`. The [export map](../../package.json) points them to this tree.

## Theed canal quarter (local experiment)

[Theed city](theed-city/README.md) is a separate outdoor route. It does not
replace the palace, its interiors or their historical recipe pins. Select
`star-wars/theed-city` in Models or compose the parts via
`@scenurgy/star-wars-pack/levels/theed-city`.
