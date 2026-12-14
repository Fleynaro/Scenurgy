# Industrial verification

[Builder guide](README.md) · [Design controls](controls.md) · [Examples](examples.ts) · [Asset tests](../../../tests/integration/assets/README.md)

## Reproduce from the repository root

```sh
npm run test:builder -- --provider industrial
npx vitest run tests/unit/industrial-*.test.ts tests/integration/assets/industrial*.test.ts
npm run test:browser -- industrial.spec.ts
```

For manual review, run `npm run dev`, open the model library and select **Buildings → Industrial**. Keep the preset seed, use zero cutaway and save PNGs from the seven standard camera positions. The [browser test](../../../tests/browser/industrial.spec.ts) waits for the model worker and canvas, saves the images and exercises material isolation, a storey cut, an edit, a controlled prompt patch, undo and invalid input. It uses scripted responses to keep the test independent of network credentials.

[![Copper Junction at three levels of detail](levels.jpg)](levels.jpg)

The production viewer exported **Copper Junction**, seed 1871. Rows run from Near to Mid to Far. Columns show perspective, front, back, left, right, top and bottom. Check the central entrance against the flanking gates, the monitor profile, the exterior stair, the pair of flues in plan and the underside of the slab. The interior loses its visible treads at Mid while the exterior stair remains. Roof seams thin out and sash detail becomes planar at distance.

The December 2026 review used Chromium and Babylon.js WebGL2 with software rendering. The Linux test harness disabled gamepad discovery to avoid a device enumeration crash. The application has no such override. Development and production runs both passed the two browser scenarios. A separate render pass used the same [gallery preview](preview.ts), [viewer](../../../apps/client/gallery/rendering/index.ts) and fixed cameras for all 36 examples at all three levels, giving 756 images inspected in contact sheets. The [thumbnail atlas](thumbnails.jpg) preserves every Near perspective. [Floor cuts](sections.jpg) and [interior close views](circulation.jpg) cover access details that a full-site camera obscures. No external reference image serves as a test baseline.

## Independent checks

- [Planning](../../../tests/unit/industrial-plan.test.ts), [loading](../../../tests/unit/industrial-facade.test.ts) and [stock](../../../tests/unit/industrial-materials.test.ts) test the core, placement, apertures, material isolation, combinations of styles and damage. The wall sweep covers 100 fitted combinations. The [roof suite](../../../tests/unit/industrial-roof.test.ts) exercises 150 scaled plans. The [roof contact test](../../../tests/unit/industrial-contact.test.ts) distinguishes pitched glass, opaque skin and ventilation wells.
- [Interior travel](../../../tests/unit/industrial-interior.test.ts), [bridge fitting](../../../tests/unit/industrial-access.test.ts) and [fixed services](../../../tests/unit/industrial-services.test.ts) cover foundations, upper destinations, elbows and utility stock. [Installed opening probes](../../../tests/integration/assets/industrial-openings.test.ts) independently check optical hits, clear and closed vehicle lanes, broken glass and a crossing between staggered halls.
- [Registry and replay](../../../tests/integration/assets/industrial.test.ts) cover exact catalog pins, cold worker reconstruction, deterministic geometry, contacts and three historical editions. The [gallery matrix](../../../tests/unit/industrial-gallery.test.ts) checks every example at three levels, complete index ownership, decreasing triangle counts and the absence of fitted rooms in coarse views. A separate provider run prepared all 36 preset designs, built their 108 representations and checked the SDK results. A manifest cross-check resolved the type, appearance and substance symbols of every reference inventory.
- New shapes reuse the common stock, slab cutter, indexed batching, registry and gallery codec. The same placement and wall constraints support a glass-sided oval depot with Victorian and science-fiction weights and a chamfered fabrication shed with a service bank and silos. The first is a sparse prompt edit. The second is a sealed worker recipe. A sealed secondary gate blocks the lane. A misspelled control fails admission. Insufficient site extent rejects that placement. Budget exhaustion yields an unknown result and publishes no partial recipe.
- A compatible provider can advertise the same output via its own catalog entry. It cannot replace a pinned recipe during replay. No example name or seed dispatches a production algorithm. The implementation supplies a single placement-scale asset and leaves other providers, district planning and authority with the existing coordinator. The checks apply to this provider. The project-wide [generation gates](../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates) and [mobile gate](../../../docs/PROJECT_ISSUES.md#p03) remain separate.

## Resource measurements

| Representation | Min / median / max triangles | Max vertices | Median / max buffer bytes | Max finish batches |
| -------------- | ---------------------------: | -----------: | ------------------------: | -----------------: |
| Near           |      3,082 / 21,622 / 50,736 |      100,192 |     1,149,444 / 2,709,024 |                 16 |
| Mid            |      1,734 / 12,074 / 27,440 |       54,616 |       649,116 / 1,475,424 |                 14 |
| Far            |       1,048 / 6,474 / 14,410 |       28,792 |         349,500 / 777,468 |                 12 |

For each preset strip `lod`, `cutaway` and `seed` from its values. Use the preset seed and the gallery feature string `buildings:industrial` in [variationKey](variation.ts). For each level, pass [survey](survey.ts) stock to [mesh](../houses/mesh.ts). Sum the index lengths divided by three, position lengths divided by three and byte lengths of positions, normals and indices across all finish batches. The [reference construction](construction.ts) supplies the per-asset part, slot and contact counts. Total records also include attachments, supports and LOD descriptors.

The largest preset uses 5,813 of 8,192 aggregate construction records. These are measurements of individual assets. Simultaneously maximizing dimensions, halls, floors, openings and services can exceed the SDK limit. The gallery is a geometry projection and can preview a design that needs more records than an installed job admits. Reduce repeated detail or split the commission into separate placements in that case. Buffer measurements exclude metadata, temporary allocations, render passes, textures and host or GPU overhead. A physical smartphone run is still needed to establish sustained frame times, memory and thermal behaviour.

## Preset inventory

Rows follow the thumbnail sheet from left to right and top to bottom. Batch triples use Near, Mid, Far order. Physical counts are per sealed asset and stay constant across a LOD transition.

| Example                    | Seed | Near △ | Mid △ | Far △ | Near bytes | Batches N/M/F | Parts | Slots | Contacts | Total records |
| -------------------------- | ---: | -----: | ----: | ----: | ---------: | ------------: | ----: | ----: | -------: | ------------: |
| Copper Junction            | 1871 |  34412 | 18208 |  9334 |    1843272 |      15/13/11 |  1621 |  1545 |      707 |          3878 |
| South Weaving Shed         | 1835 |  44288 | 17008 |  9126 |    2389632 |      15/12/10 |  1571 |  1519 |      652 |          3747 |
| Belfry Mill                | 1216 |   7290 |  5530 |  2590 |     392220 |      15/14/11 |   564 |   517 |      271 |          1357 |
| Fell Forge                 | 1288 |   3082 |  1734 |  1048 |     165948 |      12/11/10 |   207 |   192 |       88 |           492 |
| Cathedral of Steam         | 1886 |  24738 | 13062 |  7140 |    1326156 |      14/13/11 |  1235 |  1188 |      486 |          2914 |
| Brass Exchange             | 1892 |  50736 | 27440 | 14410 |    2709024 |      15/13/11 |  2429 |  2305 |     1073 |          5813 |
| Blackwater Generating Hall | 1933 |  37380 | 17992 |  9588 |    1999320 |      14/13/11 |  2084 |  1993 |      887 |          4969 |
| Ribbon Works               | 1931 |  15632 | 11768 |  7234 |     844128 |       14/11/9 |  1210 |  1126 |      700 |          3041 |
| Red Corner                 | 1927 |  20268 | 16652 | 10298 |    1094472 |      12/12/10 |  1551 |  1421 |      746 |          3722 |
| Slipway 07                 |  705 |  10692 |  3836 |  1964 |     577752 |      11/10/10 |   511 |   489 |      115 |          1120 |
| Ural Assembly              | 1968 |  19836 | 12884 |  6286 |    1060584 |      14/12/10 |  1227 |  1166 |      532 |          2930 |
| Dry Docks                  |  845 |  23880 | 19488 |  9858 |    1289520 |      13/12/10 |  1899 |  1804 |      728 |          4435 |
| River Grain Terminal       | 1021 |  20728 |  8216 |  3972 |    1081008 |      12/11/10 |  1259 |  1214 |      293 |          2771 |
| West Oil Stores            |  233 |  19368 |  7776 |  4250 |    1011312 |       13/11/9 |   970 |   930 |      332 |          2237 |
| District Heat              |  920 |  21484 | 13360 |  7236 |    1136520 |      13/13/11 |  1229 |  1156 |      685 |          3075 |
| Signal House               |  523 |  22576 | 13156 |  9316 |    1212960 |      13/11/10 |  1707 |  1552 |     1285 |          4549 |
| Intermodal East            | 1014 |  26444 | 16756 |  8606 |    1428360 |      14/11/10 |  1893 |  1816 |      622 |          4336 |
| Cold Store                 |  818 |  13856 |  5004 |  2500 |     740736 |       12/10/9 |   848 |   821 |      182 |          1856 |
| Aerodrome One              |  803 |  20980 | 11784 |  5284 |    1132920 |       11/11/9 |   904 |   838 |      364 |          2111 |
| Tram Barn                  | 2206 |  31300 | 16252 |  7450 |    1690776 |       13/11/9 |  1340 |  1278 |      376 |          2999 |
| Tidal Pumping Station      | 1924 |  21760 | 13920 |  6928 |    1162368 |      13/12/10 |   973 |   914 |      481 |          2373 |
| Valley Workshop            |  146 |   9236 |  4708 |  2408 |     498744 |      15/13/11 |   561 |   531 |      190 |          1287 |
| Glasshouse Fabrication     | 2051 |  16920 | 11628 |  6386 |     907728 |       13/11/9 |  1189 |  1144 |      473 |          2811 |
| Rain Garden Labs           |  783 |  25720 | 14804 |  8396 |    1388880 |      15/12/10 |  1766 |  1644 |      843 |          4259 |
| Oxide Works                |  317 |  20740 |  7588 |  3148 |    1108056 |      16/14/12 |   840 |   827 |      220 |          1892 |
| Silent Depot               |  503 |  15024 | 12048 |  6164 |     808992 |      15/13/12 |  1104 |  1030 |      438 |          2576 |
| Ice Core                   |  534 |  29764 | 11976 |  5030 |    1605336 |      14/12/10 |   978 |   917 |      709 |          2609 |
| Arc Terminal               |  179 |  19964 | 11716 |  4962 |    1076136 |      13/12/10 |   891 |   817 |      394 |          2107 |
| Bio Loop                   |  164 |  32396 | 11120 |  5398 |    1722504 |      15/12/10 |  1321 |  1272 |      654 |          3252 |
| Polar Foundry              |  395 |  25404 | 12004 |  6562 |    1360104 |      14/12/10 |  1362 |  1306 |      579 |          3252 |
| Photon Tower               |   29 |  25156 | 15716 | 10636 |    1344216 |      13/11/10 |  1783 |  1623 |     1359 |          4770 |
| Mercury Arcology           |  865 |  38464 | 23320 | 13236 |    2077056 |      13/12/10 |  2058 |  1899 |     1304 |          5265 |
| Neon Distillery            |  846 |  32288 | 16032 |  8110 |    1708800 |      15/13/11 |  1455 |  1380 |      714 |          3554 |
| Helix Station              |  342 |  11284 |  3884 |  2230 |     597240 |      12/11/10 |   572 |   552 |      128 |          1257 |
| Sunward Yards              |  773 |  15496 |  5848 |  2164 |     838128 |        10/9/9 |   425 |   407 |      125 |           961 |
| Abyssal Exchange           |  989 |  31044 | 12100 |  5526 |    1656216 |      14/12/10 |   986 |   933 |      601 |          2525 |
