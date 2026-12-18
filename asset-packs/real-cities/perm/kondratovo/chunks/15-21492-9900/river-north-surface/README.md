# Northern extension of the Mulyanka source surface

The same hydro_a feature **18839718** on four original MapToGame vector
pages (21492–21493 by 9900–9901) continues north of the existing southern
material. The signed, derived source polygons preserve matching parts
and the hole rings; no nearby swamp or separate water ID is incorporated.
The outer limits of this window are 56.12050–56.12942 E and
57.98775–57.99239 N. The water stops at the red selection, not at an
inferred opposite bank. The clip contains two separated patches from this same ID. The smaller northern water patch stays independent: do not fill its 46.9 m gap. The southern and northern packages only share
the exact 57.98775 parallel (projected with the common ENU anchors).

Source-page cap repairs are only the same water ID on both sides,
with explicitly matching intervals up to 4 cm apart due to source tile
quantization. The small intersection repair belongs to all four matching
source pages, not to an inferred land parcel. The water surface uses the
same **nominal** height as the southern pass. River depth, hydrology,
terrain and pedestrian routes are not authored here. The exposed straight
edge in isolated visual previews is the east clip of the selection.

Rebake with `python compile-surface.py`; verify with `--check`
(Shapely >= 2.1). Only derived geometry is tracked, never the source
database, HTTP replies or panorama media.
