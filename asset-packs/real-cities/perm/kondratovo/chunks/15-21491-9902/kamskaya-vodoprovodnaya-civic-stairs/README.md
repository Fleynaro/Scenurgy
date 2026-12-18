# Civic terrace on the lower Vodoprovodnaya approach

The original 60.778 m pedestrian axis 5923237 (15/21491/9902#201) runs in front of the public-side storefronts. Two different street-visible steps are between the mapped lawn islands 1667465/2515229/2261428; photo-derived step height, apron width and handrail positions are estimates fitted to those original gaps. Both are entirely outside the original road and lawn surfaces. No particular business, sign, operating entrance, building geometry, car or connection to the enclosed yard is added.

The original pedestrians' XZ axis is unchanged. The raised visual approach transitions back to the base elevation at both ends and is trimmed against recorded 2293576 using its established 4.2 m rendering width (not a survey). The original road and grass islands are not changed. Strict archive and distant whole-map overview retain their original low-detail surfaces.

Integration: apply `withoutVodCivicFlatFootway(tiles,cell)` only to Panorama Detail tile input before generic archive drawing; then `drawVodCivicStairs(s,cell)`. Bounds: `vodCivicStairsCellBounds`. Do not draw the replacement on top of the original flat walk.