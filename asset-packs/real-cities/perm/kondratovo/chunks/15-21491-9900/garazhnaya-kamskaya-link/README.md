# Garazhnaya · west Kamskaya archive junction

The surveyed centerline of original Garazhnaya road 16102506 (#23) joins
Vodoprovodnaya at the previously drawn T and native Kamskaya at its own T.
Both receiving arms of the archived local Kamskaya 13565979 (#33) are kept up to
their native ends; no synthetic beyond-tile geometry or side drives are included.
The shared surfaces are unioned and existing receipt faces are removed.

Widths are the initial drawing conventions, not surveyed edges; retain the
signed centerlines while trimming only the provisional shoulders if a source
building is too close. The original owner/part rings and measured caps are not
moved. Use neutral first-pass materials, no invented facade openings.

Rebuild using Shapely 2.1: python compile-link.py <directory containing MapToGame
HTTP pages 21490/21491-9900/9901 as JSON>. This package stores only the selected
positions and native page checksums.
