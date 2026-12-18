# Slobodskaya, Svetlaya and the Sportivnaya junction

First-pass, no surveyed facades, vegetation, people or vehicles. Existing source volumes use the same metre frame as Centralnaya. The parent section keeps its exact southern cap; here the original branch runs down Slobodskaya for 105.920 m and covers all 164.078 m of Svetlaya. This stops along Slobodskaya at the measured Sportivnaya node, rather than fabricating a continuation or moving a street.

| Source feature on 15/21491/9903 | Function |
| --- | --- |
| 16017385 (road #118) | Slobodskaya; starts here at [691.10598, -499.54293] and ends at [731.75775, -597.35184] |
| 12000279 (road #128) | Svetlaya, matches name geometry 7152; both ends are original road endpoints |
| 16164372 (road #112) | Sportivnaya confirms the common terminal node, but is not drawn here |

Svetlaya's eastern endpoint [801.29226, -453.13494] is approximately 39.63 m short of the mapped Mulyanka water polygon. On the available pages (15/21491/9903, 15/21491/9904, 15/21492/9903 and 15/21492/9904) there is no archived roadway from that endpoint to the water. Do not extend it to the bank or connect it to unrelated roads.

## Separate prospective pedestrian route, not modeled

A different archived route on 15/21492/9903 is Verbnaia 16164373 → path 4854177 → pedestrian bridge 9051763 → path 644401 → path 17892275. The confirmed bridge is explicitly class=10_pedestrian, struct=bridge, z_level=1. Its source centreline goes from [1311.75978, -605.77508] to [1326.68043, -605.77016], a length of 14.921 m; 12.377 m of it intersects the archived Mulyanka water area in plan. This proves an archived pedestrian connection only, not a contemporary access assessment, bridge design or vehicle crossing. The landing trail has no residential building footprints within 36 m in the available archive. No link to Svetlaya, river crossing mesh or path is created by this package.

Regenerate both prior and current shell packages from the local MapToGame HTTP source page using the adjoining [compiler](../central-slobodskaya/compile.py), with --corridor slobodskaya-svetlaya for this extension. No downloaded photos or private archive media are included.
