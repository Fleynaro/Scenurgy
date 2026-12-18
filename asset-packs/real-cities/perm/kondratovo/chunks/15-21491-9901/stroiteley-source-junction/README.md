# Stroiteley first public source junction

This provisional ribbon follows the unshifted MapToGame road axes in the district's WGS84 ENU frame. Main road 20180145 contains source features 15/21491/9901 #109 and 15/21491/9900 #49. Source road label 3006398 identifies its north-eastern reach as Stroiteley. Its approach 352128 contains 15/21491/9901 #108 and 15/21491/9900 #41. The approach is clipped at the supplied southern sector boundary; the main strip stops at the eastern edge of its native source page ready for a neighbouring delivery. Shosseynaya's separate road axis is not invented into this junction.

Both original centerlines retain their native cap points. Rendering uses the project’s class-7 fallback width of 6.7m (not a survey claim), then dissolves their overlapping footprint into one surface, clipping it to 96m game cells. No paint, kerb, pedestrian link, foliage or road structure is inferred. No raw photos, street address data, or DB entries are included.

The standalone `drawStroiteleyJunction` and `stroiteleyJunctionBounds` hooks can be called for a full view or individual streamed owners. Compiler: `python compile-junction.py <folder containing local 21491-9900.json and 21491-9901.json HTTP responses>` with Shapely 2.1. Test: `vitest run tests/integration/real-cities-stroiteley-source-junction.test.ts`.
