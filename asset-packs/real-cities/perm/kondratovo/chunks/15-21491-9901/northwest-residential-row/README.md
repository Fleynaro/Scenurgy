# Four original residential envelopes, northern Kondratovo expansion

[Parent chunk](../). This is a geometry-only first pass for four adjacent apartment blocks in the new north-west sector. Each number is one independent builder. The authoritative source for plan and part heights is the local MapToGame HTTP reader. Longitude/latitude is converted through WGS84 ECEF to the existing district ENU origin. No roofs, doors, windows, floors or colours are estimated from photographs; neutral stock materials indicate that facade review is still pending. The archive roof is the horizontal top of each signed height volume, not evidence for a pitched roof. No raw photos or DB content are shipped.

| Building | Archive part heights (metres) | Source features in 15/21491/9901 |
|---|---|---|
| 2125322591 | 3, 48, 51 | 820, 824, 828 |
| 2125322701 | 3, 48 | 819, 826 |
| 2125322781 | 3, 48 | 815, 827 |
| 2125322851 | 3, 48 | 838, 843; also 15/21491/9900 #555 |

The last tower straddles native source pages. Its two matched caps are bridged with just 0.1023 square metres; no doubled wall or source clipping cap appears across the roof. Horizontal bands union the original parts before wall emission. At each height, roof triangles cover only the area not occupied by the next band.

`drawNorthwestResidentialRow` draws a whole preview or exactly the houses belonging to one game cell. `northwestRowBounds` includes the full physical extents of all one-owner houses to prevent early culling. Expose `northwestRowHomes[].card` only if individual gallery browsing is desired. Run `tests/integration/real-cities-northwest-residential-row.test.ts`; the offline compiler takes local /v1/chunks response JSONs and is not required by the runtime.

