# Western Polevaya survey loop

The next adjacent first-pass block follows 398.254 m of archived axes west of
the earlier Polevaya route, not toward the Naberezhnaya sector. The return
route follows native street 20324948 and rejoins the same Vodoprovodnaya.
No panorama-only façade detail or actual pavement material is assumed.

| Original source | Boundary / native join (east,north in m) |
| --- | --- |
| 15/21490/9900 #29, road 16164316 | Detstva [144.107,1413.861] → western T [95.313,1374.338] |
| 15/21490/9900 #27 and 15/21490/9901 #39, road 20324948 | Page contact [204.403,1238.313] → [204.403,1238.274] |
| 15/21490/9901 #39 and 15/21491/9901 #114, road 20324948 | Page contact [243.475,1187.386] → [243.515,1187.386] |
| 15/21491/9901 #116, road 11853544 | Exact original T [263.190,1161.764] → already modeled T [313.681,1202.107] |

The independent source caps stay in the published evidence. A narrow surface
repair closes just the page gaps (4 cm), not the mapped axes. The provisional
4 m road reserves 22 cm at nearby original building walls, trims 25.634 m² of
the margin, and omits 8.186 m² of overlapping earlier ground. There are
1,551.478 m² of new carriageway in six streamed owners.

40 complete original building groups (43 native feature pieces) preserve their
source positions, stepped volumes, cap outlines, and 3/6 m heights. There are
no new inferred windows, doors, roof pitches, or private approaches.

Rebuild: python compile-link.py <directory with all four 21490/21491 x
9900/9901 MapToGame HTTP geometry pages>. Requires Shapely 2.1.
