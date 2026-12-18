# East civic sidewalk network

The two parallel sidewalks and five shorter branches are seven exact line
records from local MapToGame HTTP vector page 15/21492/9901. The selected
runs are station ranges `6..11` of `18371591`, and `8..9` of `10008861`.
The original point at the west side connects to `10060412`. At the east
side the first sidewalk meets `14213739`; confirmed branch `1691624`
connects the second one to the same existing path. The other four branches
span existing/new parallel walks. Contact offsets of under 0.15 m are
recorded unchanged, not promoted to exact common centerline nodes.

1.65 m sidewalks / 1.4 m short links are nominal widths. Existing pavement
is subtracted before triangulation. No line beyond these junctions, entrance,
marking, kerb, or inferred connector across the arterial is added. Nearby
`1244240`, `6159449`, and `10312004` are separate traces with no verified
second connection and are deliberately outside this network. No new access
or right-of-way is inferred. Reproduce `python compile.py --check` with
Shapely >= 2.1.

Four local archive views (`1408526333`, `1408528540`, `1408530338`,
`1408531851`) support the rectangular grey pavers and grass strips at
the west/middle frontage. The views do not provide measured widths or a
complete view of the eastern end; that end remains archive geometry.
No panorama image was exported.
