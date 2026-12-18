# Izumrudnaya source street

The full 93.260 m of 15/21490/9901 #37 (road 7830550) is modeled in its
original position. Its local street name comes from coincident source
label #31, ID 446449. It adds 334.724 m² of provisional 4 m pavement.

The original western T is exactly [105.406,1036.056]. The eastern source
cap [151.105,954.781] remains 0.107962 m from the receiving axis
[151.166,954.692]; it is not snapped. To accept the eastern connection,
the compiler checks the new surface against the actual earlier pavement
triangles, not another assumed envelope: overlap within the 3 m test
radius is 7.612 m² on the east and 8.084 m² on the west. 15.698 m² of all
earlier road surface and 22.620 m² of protected building margins are
excluded from the new mesh. No elevated road, bridge, or #38 is included.

Seven new independent owner IDs retain eight native feature pieces and
2/6 m source heights. No façade detail is invented. Rebuild with Python and
Shapely 2.1 using archived MapToGame HTTP pages 21490/21491 × 9900/9901.
